/**
 * Cloudflare Pages Static-Native Engine for 考研英语（二）十年真题书架
 * - Loads static JSON datasets from /english/data/* (cached in memory, edge-CDN friendly)
 * - Persists all user answers, drafts, vocabulary book, long sentences, AI diagnostic logs,
 *   and reference checks in browser localStorage with JSON export/import backup support.
 */

import { cloudSync, type CloudUser } from '../cloudSync';
import { computeAnalytics, generateAIDiagnosticReport } from './aiEngine';
import { analyzeSentence } from './sentenceAnalyzer';
import type {
  AIReport,
  AnalyticsData,
  AttemptRecord,
  DictEntryRaw,
  DictResult,
  ExamDraft,
  ExamPaper,
  ExamShelfItem,
  KaoyanReference,
  LibrarySummary,
  QuestionLogEntry,
  SentenceAnalysis,
  SentenceItem,
  UserStore,
  VocabItem,
} from './types';

const LEGACY_STORAGE_KEY = 'kaoyan-english2-library-v1';
const GUEST_STORAGE_KEY = 'kaoyan-english2-guest-v1';

const DEFAULT_STORE: UserStore = {
  version: 1,
  settings: {
    targetScore: 75,
    examTrack: '英语（二）',
    aiProvider: 'local',
    aiApiKey: '',
    aiModel: '',
  },
  drafts: {},
  unlockedTranslations: {},
  attempts: [],
  questionLogs: [],
  vocab: {},
  sentences: [],
  aiReports: [],
  referenceChecks: {},
};

const SCOPE_LABELS: Record<string, string> = {
  all: '全卷客观题 (1–45)',
  cloze: 'Section I 完形填空 (1–20)',
  'text-1': 'Reading Part A · Text 1 (21–25)',
  'text-2': 'Reading Part A · Text 2 (26–30)',
  'text-3': 'Reading Part A · Text 3 (31–35)',
  'text-4': 'Reading Part A · Text 4 (36–40)',
  partB: 'Reading Part B 新题型 (41–45)',
};

const IRREGULAR_LEMMAS: Record<string, string> = {
  was: 'be', were: 'be', been: 'be', am: 'be', is: 'be', are: 'be',
  had: 'have', has: 'have', having: 'have',
  did: 'do', does: 'do', done: 'do', doing: 'do',
  went: 'go', gone: 'go', goes: 'go',
  saw: 'see', seen: 'see',
  took: 'take', taken: 'take',
  gave: 'give', given: 'give',
  made: 'make', making: 'make',
  came: 'come', coming: 'come',
  became: 'become', becoming: 'become',
  began: 'begin', begun: 'begin', beginning: 'begin',
  found: 'find', thought: 'think', brought: 'bring', bought: 'buy',
  caught: 'catch', taught: 'teach', sought: 'seek', fought: 'fight',
  built: 'build', sent: 'send', spent: 'spend', lent: 'lend',
  felt: 'feel', kept: 'keep', left: 'leave', slept: 'sleep',
  met: 'meet', led: 'lead', fed: 'feed', held: 'hold', told: 'tell', sold: 'sell',
  stood: 'stand', understood: 'understand', won: 'win', lost: 'lose',
  paid: 'pay', said: 'say', laid: 'lay', ran: 'run', running: 'run',
  sat: 'sit', sitting: 'sit', got: 'get', gotten: 'get', getting: 'get',
  wrote: 'write', written: 'write', writing: 'write',
  spoke: 'speak', spoken: 'speak', broke: 'break', broken: 'break',
  chose: 'choose', chosen: 'choose', drove: 'drive', driven: 'drive',
  rose: 'rise', risen: 'rise', fell: 'fall', fallen: 'fall',
  grew: 'grow', grown: 'grow', knew: 'know', known: 'know',
  threw: 'throw', thrown: 'throw', drew: 'draw', drawn: 'draw',
  shown: 'show', proved: 'prove', proven: 'prove',
  men: 'man', women: 'woman', children: 'child', people: 'person',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad',
  more: 'much', most: 'much', less: 'little', least: 'little',
  feet: 'foot', teeth: 'tooth', lives: 'life',
};

let activeUserId: string | null = null;
let storeCache: UserStore | null = null;
let syncTimer: number | null = null;
let pendingDirty = false;
let lastKnownRevision = 0;
let lastPullTime = 0;
let pullInFlight = false;
let examsPromise: Promise<{ exams: ExamPaper[]; byYear: Record<number, ExamPaper> }> | null = null;
let dictPromise: Promise<{ entries: Record<string, DictEntryRaw>; inflections: Record<string, string> }> | null = null;
let refPromise: Promise<KaoyanReference> | null = null;

function currentStorageKey(): string {
  return activeUserId ? `kaoyan-english2-user-${activeUserId}` : GUEST_STORAGE_KEY;
}

function normalizeStore(parsed: Partial<UserStore> | null | undefined): UserStore {
  if (!parsed || typeof parsed !== 'object') return structuredClone(DEFAULT_STORE);
  return {
    ...DEFAULT_STORE,
    ...parsed,
    settings: { ...DEFAULT_STORE.settings, ...(parsed.settings || {}) },
    drafts: parsed.drafts || {},
    unlockedTranslations: parsed.unlockedTranslations || {},
    attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    questionLogs: Array.isArray(parsed.questionLogs) ? parsed.questionLogs : [],
    vocab: parsed.vocab || {},
    sentences: Array.isArray(parsed.sentences) ? parsed.sentences : [],
    aiReports: Array.isArray(parsed.aiReports) ? parsed.aiReports : [],
    referenceChecks: parsed.referenceChecks || {},
  };
}

function readRawKey(key: string): UserStore | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return normalizeStore(JSON.parse(raw) as Partial<UserStore>);
  } catch {
    return null;
  }
}

function hasAnyUserData(s: UserStore): boolean {
  return (
    Object.keys(s.vocab || {}).length > 0 ||
    (s.sentences || []).length > 0 ||
    (s.attempts || []).length > 0 ||
    (s.questionLogs || []).length > 0 ||
    Object.values(s.drafts || {}).some((d) => Object.keys(d.answers || {}).length > 0) ||
    Object.keys(s.referenceChecks || {}).length > 0
  );
}

function mergeStores(base: UserStore, incoming: UserStore): UserStore {
  const out = structuredClone(base);

  for (const [word, inc] of Object.entries(incoming.vocab || {})) {
    const ex = out.vocab[word];
    if (!ex) {
      out.vocab[word] = structuredClone(inc);
    } else {
      const rank = { new: 0, learning: 1, mastered: 2 } as const;
      ex.mastery = rank[inc.mastery] > rank[ex.mastery] ? inc.mastery : ex.mastery;
      ex.starred = ex.starred || inc.starred;
      ex.clickCount = Math.max(ex.clickCount || 1, inc.clickCount || 1);
      ex.reviewCount = Math.max(ex.reviewCount || 0, inc.reviewCount || 0);
      if (!ex.note && inc.note) ex.note = inc.note;
      for (const ctx of inc.contexts || []) {
        if (!ex.contexts.some((c) => c.year === ctx.year && c.sentence === ctx.sentence)) {
          ex.contexts.push(ctx);
        }
      }
      ex.contexts = ex.contexts.slice(0, 8);
    }
  }

  for (const s of incoming.sentences || []) {
    if (!out.sentences.some((x) => x.sentence === s.sentence && x.year === s.year)) {
      out.sentences.push(structuredClone(s));
    }
  }

  const attIds = new Set(out.attempts.map((a) => a.id));
  for (const a of incoming.attempts || []) {
    if (!attIds.has(a.id)) {
      out.attempts.push(structuredClone(a));
      attIds.add(a.id);
    }
  }
  out.attempts.sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());

  const qlIds = new Set(out.questionLogs.map((q) => q.id));
  for (const q of incoming.questionLogs || []) {
    if (!qlIds.has(q.id)) {
      out.questionLogs.push(structuredClone(q));
      qlIds.add(q.id);
    }
  }

  for (const [yr, scopes] of Object.entries(incoming.unlockedTranslations || {})) {
    out.unlockedTranslations[yr] = [...new Set([...(out.unlockedTranslations[yr] || []), ...scopes])];
  }

  for (const [yr, dr] of Object.entries(incoming.drafts || {})) {
    const ex = out.drafts[yr];
    if (!ex) {
      out.drafts[yr] = structuredClone(dr);
    } else {
      ex.answers = { ...(dr.answers || {}), ...(ex.answers || {}) };
      ex.submittedScopes = { ...(dr.submittedScopes || {}), ...(ex.submittedScopes || {}) };
      ex.elapsedSeconds = Math.max(ex.elapsedSeconds || 0, dr.elapsedSeconds || 0);
    }
  }

  const repIds = new Set(out.aiReports.map((r) => r.id));
  for (const r of incoming.aiReports || []) {
    if (!repIds.has(r.id)) {
      out.aiReports.push(structuredClone(r));
      repIds.add(r.id);
    }
  }
  out.aiReports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  out.aiReports = out.aiReports.slice(0, 50);

  out.referenceChecks = { ...(incoming.referenceChecks || {}), ...(out.referenceChecks || {}) };
  return out;
}

function getStore(): UserStore {
  if (storeCache) return storeCache;
  const key = currentStorageKey();
  const existing = readRawKey(key);
  if (existing) {
    storeCache = existing;
    return storeCache;
  }
  if (!activeUserId) {
    const legacy = readRawKey(LEGACY_STORAGE_KEY);
    if (legacy) {
      storeCache = legacy;
      try {
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(legacy));
      } catch {
        // ignore
      }
      return storeCache;
    }
  }
  storeCache = structuredClone(DEFAULT_STORE);
  return storeCache;
}

async function pushWithConflictMerge(keepalive = false) {
  if (!activeUserId || !cloudSync.user || !storeCache) return;
  pendingDirty = false;
  const res = await cloudSync.pushEnglishState(storeCache, {
    keepalive,
    baseRevision: lastKnownRevision,
  });
  if (!res) return;
  lastKnownRevision = res.revision;
  if (res.merged && res.state) {
    storeCache = normalizeStore(res.state as Partial<UserStore>);
    try {
      localStorage.setItem(currentStorageKey(), JSON.stringify(storeCache));
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('kaoyan-cloud-updated'));
  }
}

function scheduleCloudPush(immediate = false) {
  if (!activeUserId || !cloudSync.user) return;
  pendingDirty = true;
  if (syncTimer) {
    window.clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (immediate) {
    void pushWithConflictMerge(false);
  } else {
    syncTimer = window.setTimeout(() => {
      syncTimer = null;
      void pushWithConflictMerge(false);
    }, 650);
  }
}

async function pullLatestFromCloud(force = false) {
  if (!activeUserId || !cloudSync.user || pullInFlight || pendingDirty) return;
  const now = Date.now();
  if (!force && now - lastPullTime < 5000) return;
  pullInFlight = true;
  lastPullTime = now;
  try {
    const { state: cloudRaw, updatedAt, revision } = await cloudSync.fetchEnglishState();
    if (cloudRaw && revision > lastKnownRevision) {
      const cloudStore = normalizeStore(cloudRaw as Partial<UserStore>);
      storeCache = cloudStore;
      lastKnownRevision = revision;
      try {
        localStorage.setItem(currentStorageKey(), JSON.stringify(cloudStore));
      } catch {
        // ignore
      }
      cloudSync.setStatus('synced', { lastSyncedAt: updatedAt || new Date().toISOString(), lastError: null });
      window.dispatchEvent(new CustomEvent('kaoyan-cloud-updated'));
    }
  } catch {
    // ignore silent background pull failure
  } finally {
    pullInFlight = false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (pendingDirty && activeUserId && cloudSync.user && storeCache) {
      void pushWithConflictMerge(true);
    }
  });
  window.addEventListener('focus', () => {
    void pullLatestFromCloud(false);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void pullLatestFromCloud(false);
    }
  });
  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void pullLatestFromCloud(false);
    }
  }, 30000);
}

function saveStore(next: UserStore, immediateCloud = false) {
  storeCache = next;
  try {
    localStorage.setItem(currentStorageKey(), JSON.stringify(next));
  } catch {
    // ignore quota error gracefully
  }
  scheduleCloudPush(immediateCloud);
}

function updateStore<T>(mutator: (store: UserStore) => T, immediateCloud = false): T {
  const store = getStore();
  const result = mutator(store);
  saveStore(store, immediateCloud);
  return result;
}

function loadExams() {
  if (!examsPromise) {
    examsPromise = fetch('/english/data/exams.json')
      .then((r) => {
        if (!r.ok) throw new Error(`加载真题数据失败 (${r.status})`);
        return r.json() as Promise<ExamPaper[]>;
      })
      .then((exams) => ({
        exams,
        byYear: Object.fromEntries(exams.map((e) => [e.year, e])) as Record<number, ExamPaper>,
      }));
  }
  return examsPromise;
}

function loadDict() {
  if (!dictPromise) {
    dictPromise = fetch('/english/data/kaoyan-dict.json')
      .then((r) => {
        if (!r.ok) throw new Error(`加载考研词典失败 (${r.status})`);
        return r.json() as Promise<{ entries: Record<string, DictEntryRaw>; inflections: Record<string, string> }>;
      });
  }
  return dictPromise;
}

function loadReference() {
  if (!refPromise) {
    refPromise = fetch('/english/data/kaoyan-reference.json').then((r) => {
      if (!r.ok) throw new Error(`加载高频词宝典失败 (${r.status})`);
      return r.json() as Promise<KaoyanReference>;
    });
  }
  return refPromise;
}

function lookupSingleWord(
  rawWord: string,
  dict: { entries: Record<string, DictEntryRaw>; inflections: Record<string, string> }
): DictResult | null {
  const cleaned = rawWord.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (!cleaned) return null;

  const { entries, inflections } = dict;
  if (entries[cleaned]) return { word: cleaned, lemma: cleaned, ...entries[cleaned] };
  if (inflections[cleaned] && entries[inflections[cleaned]]) {
    const lemma = inflections[cleaned];
    return { word: cleaned, lemma, ...entries[lemma] };
  }
  if (IRREGULAR_LEMMAS[cleaned] && entries[IRREGULAR_LEMMAS[cleaned]]) {
    const lemma = IRREGULAR_LEMMAS[cleaned];
    return { word: cleaned, lemma, ...entries[lemma] };
  }

  const cands: string[] = [];
  if (cleaned.endsWith('ies') && cleaned.length > 4) cands.push(cleaned.slice(0, -3) + 'y');
  if (cleaned.endsWith('ied') && cleaned.length > 4) cands.push(cleaned.slice(0, -3) + 'y');
  if (cleaned.endsWith('es') && cleaned.length > 3) cands.push(cleaned.slice(0, -2), cleaned.slice(0, -1));
  if (cleaned.endsWith('s') && cleaned.length > 2) cands.push(cleaned.slice(0, -1));
  if (cleaned.endsWith('ed') && cleaned.length > 4) {
    cands.push(cleaned.slice(0, -2), cleaned.slice(0, -1));
    if (cleaned.length > 5 && cleaned[cleaned.length - 3] === cleaned[cleaned.length - 4]) {
      cands.push(cleaned.slice(0, -3));
    }
  }
  if (cleaned.endsWith('ing') && cleaned.length > 5) {
    cands.push(cleaned.slice(0, -3), cleaned.slice(0, -3) + 'e');
    if (cleaned.length > 6 && cleaned[cleaned.length - 4] === cleaned[cleaned.length - 5]) {
      cands.push(cleaned.slice(0, -4));
    }
  }
  if (cleaned.endsWith('ly') && cleaned.length > 4) cands.push(cleaned.slice(0, -2), cleaned.slice(0, -2) + 'e');
  if (cleaned.endsWith('er') && cleaned.length > 4) cands.push(cleaned.slice(0, -2), cleaned.slice(0, -1));
  if (cleaned.endsWith('est') && cleaned.length > 5) cands.push(cleaned.slice(0, -3), cleaned.slice(0, -2));

  for (const c of cands) {
    if (entries[c]) return { word: cleaned, lemma: c, ...entries[c] };
  }
  return null;
}

function resolveKaoyanWord(
  rawInput: string,
  dict: { entries: Record<string, DictEntryRaw>; inflections: Record<string, string> }
): DictResult {
  const normalized = (rawInput || '').trim().replace(/[’‘]/g, "'");
  const withoutPossessive = normalized.replace(/'s$/i, '');

  if (withoutPossessive.includes('-')) {
    const exactNoHyphen = lookupSingleWord(withoutPossessive.replace(/-/g, ''), dict);
    if (exactNoHyphen) return { ...exactNoHyphen, displayWord: withoutPossessive };

    const parts = withoutPossessive.split('-').filter(Boolean);
    const resolvedParts = parts.map((p) => lookupSingleWord(p, dict)).filter((x): x is DictResult => Boolean(x));
    if (resolvedParts.length > 0) {
      return {
        word: withoutPossessive.toLowerCase(),
        lemma: withoutPossessive.toLowerCase(),
        displayWord: withoutPossessive,
        pos: '复合词',
        meaning: resolvedParts.map((r) => `${r.lemma}（${r.meaning.split('；')[0]}）`).join(' + '),
        tip: '考研真题高频连字符复合词，可按构词成分精准推导语境义。',
        parts: resolvedParts,
        isHighFreq: resolvedParts.some((r) => r.isHighFreq),
        secondaryTrap: resolvedParts.find((r) => r.secondaryTrap)?.secondaryTrap,
      };
    }
  }

  const baseToken = withoutPossessive.split("'")[0];
  const found = lookupSingleWord(baseToken, dict) || lookupSingleWord(normalized, dict);
  if (found) return { ...found, displayWord: normalized };

  return {
    word: baseToken.toLowerCase(),
    lemma: baseToken.toLowerCase(),
    displayWord: normalized,
    pos: 'n./专名',
    meaning: '真题上下文词项/专有名词（请结合所在句语境理解）',
  };
}

function getExamQuestionMap(exam: ExamPaper) {
  const map: Record<number, { answer: string; points: number; section: string; questionType: string; explanation: string }> = {};
  for (const q of exam.cloze.questions) {
    map[q.number] = { answer: q.answer, points: 0.5, section: 'cloze', questionType: q.questionType || 'cloze', explanation: q.explanation };
  }
  for (const t of exam.readingPartA.texts) {
    for (const q of t.questions) {
      map[q.number] = { answer: q.answer, points: 2.0, section: t.id, questionType: q.questionType || 'reading_detail', explanation: q.explanation };
    }
  }
  for (const it of exam.readingPartB.items) {
    map[it.number] = {
      answer: it.answer,
      points: 2.0,
      section: 'partB',
      questionType: it.questionType || (exam.readingPartB.type === 'subheading' ? 'part_b_subheading' : 'part_b_matching'),
      explanation: it.explanation,
    };
  }
  return map;
}

export const api = {
  async getLibrary(): Promise<{ exams: ExamShelfItem[]; summary: LibrarySummary }> {
    const [{ exams, byYear }, dict] = await Promise.all([loadExams(), loadDict()]);
    const store = getStore();
    const analytics = computeAnalytics(store, byYear, dict.entries);

    const list: ExamShelfItem[] = exams.map((ex) => {
      const yrKey = String(ex.year);
      const draft = store.drafts[yrKey] || { answers: {}, elapsedSeconds: 0 };
      const yrAttempts = store.attempts.filter((a) => a.year === ex.year);
      const fullAttempts = yrAttempts.filter((a) => a.scope === 'all');
      const latestAttempt = yrAttempts[yrAttempts.length - 1] || null;
      const bestFull = fullAttempts.reduce<AttemptRecord | null>(
        (best, a) => (!best || a.scoreEarned > best.scoreEarned ? a : best),
        null
      );

      const submittedQs = new Set(store.questionLogs.filter((l) => l.year === ex.year).map((l) => l.questionNumber));
      const draftAnswered = Object.keys(draft.answers || {}).filter((k) => draft.answers[k]).length;
      const unlockedScopes = store.unlockedTranslations[yrKey] || [];

      return {
        year: ex.year,
        title: ex.title,
        clozeTitle: ex.cloze.topicTitle,
        summaryTopics: ex.summaryTopics,
        partBType: ex.readingPartB.type,
        chartTitle: ex.writing.partB.chartTitle,
        pdfUrl: `/english/pdfs/${ex.year}.pdf`,
        stats: {
          draftAnswered,
          submittedUniqueCount: submittedQs.size,
          attemptsCount: yrAttempts.length,
          fullAttemptsCount: fullAttempts.length,
          latestScore: latestAttempt
            ? { earned: latestAttempt.scoreEarned, possible: latestAttempt.scorePossible, accuracy: latestAttempt.accuracy, scope: latestAttempt.scope }
            : null,
          bestFullScore: bestFull ? bestFull.scoreEarned : null,
          hasUnlockedAnyTranslation: unlockedScopes.length > 0,
          unlockedScopes,
        },
      };
    });

    return {
      exams: list,
      summary: {
        vocabCount: Object.keys(store.vocab || {}).length,
        vocabMastered: Object.values(store.vocab || {}).filter((v) => v.mastery === 'mastered').length,
        sentencesCount: (store.sentences || []).length,
        totalQuestionsDone: analytics.uniqueQuestionsDone,
        totalAttempts: (store.attempts || []).length,
        predictedTotal: analytics.predictedTotal,
        predictedRange: analytics.predictedRange,
        levelBadge: analytics.levelBadge,
        aiReportsCount: (store.aiReports || []).length,
        targetScore: store.settings?.targetScore || 75,
      },
    };
  },

  async getExam(year: number): Promise<{
    exam: ExamPaper;
    draft: ExamDraft;
    attempts: AttemptRecord[];
    unlockedScopes: string[];
    savedSentences: string[];
    savedVocabWords: string[];
  }> {
    const { byYear } = await loadExams();
    const exam = byYear[year];
    if (!exam) throw new Error(`未找到 ${year} 年真题`);
    // Warm up dictionary in background so first word click is instantaneous
    loadDict().catch(() => {});

    const store = getStore();
    const yrKey = String(year);
    const draft: ExamDraft = store.drafts[yrKey] || {
      answers: {},
      subjective: { translation: '', writingA: '', writingB: '' },
      eliminated: {},
      flagged: [],
      elapsedSeconds: 0,
      submittedScopes: {},
    };

    const attempts = store.attempts.filter((a) => a.year === year);
    if (draft.submittedScopes && Object.keys(draft.submittedScopes).length > 0) {
      const mergedAnswers = { ...(draft.answers || {}) };
      const attemptById = Object.fromEntries(attempts.map((a) => [a.id, a]));
      for (const attId of Object.values(draft.submittedScopes)) {
        const att = attemptById[attId];
        if (!att) continue;
        for (const d of att.details || []) {
          if (d.userAnswer && !mergedAnswers[String(d.questionNumber)]) {
            mergedAnswers[String(d.questionNumber)] = d.userAnswer;
          }
        }
      }
      draft.answers = mergedAnswers;
    }

    return {
      exam,
      draft,
      attempts,
      unlockedScopes: store.unlockedTranslations[yrKey] || [],
      savedSentences: store.sentences.filter((s) => s.year === year).map((s) => s.sentence),
      savedVocabWords: Object.keys(store.vocab || {}),
    };
  },

  async lookupWord(word: string): Promise<DictResult> {
    const dict = await loadDict();
    const result = resolveKaoyanWord(word, dict);
    const store = getStore();
    return { ...result, inVocab: Boolean(store.vocab[result.lemma]) };
  },

  async getVocab(): Promise<{ items: VocabItem[] }> {
    const dict = await loadDict();
    const store = getStore();
    const items = Object.values(store.vocab || {})
      .map((item) => {
        const d = dict.entries[item.word]
          ? ({ word: item.word, lemma: item.word, ...dict.entries[item.word] } as DictResult)
          : resolveKaoyanWord(item.word, dict);
        return { ...item, dict: d };
      })
      .sort((a, b) => new Date(b.lastClickedAt).getTime() - new Date(a.lastClickedAt).getTime());
    return { items };
  },

  async saveVocab(payload: {
    word: string;
    displayWord?: string;
    year?: number;
    sectionLabel?: string;
    sentence?: string;
  }): Promise<{ item: VocabItem; dict: DictResult }> {
    const dict = await loadDict();
    const looked = resolveKaoyanWord(payload.word, dict);
    const key = looked.lemma || payload.word.toLowerCase();
    const now = new Date().toISOString();

    const item = updateStore((store) => {
      const existing = store.vocab[key];
      const ctx = payload.year && payload.sentence
        ? { year: payload.year, sectionLabel: payload.sectionLabel || '', sentence: payload.sentence.slice(0, 320), surface: payload.displayWord || payload.word }
        : null;
      if (existing) {
        existing.clickCount = (existing.clickCount || 1) + 1;
        existing.lastClickedAt = now;
        if (ctx && !existing.contexts.some((c) => c.year === ctx.year && c.sentence === ctx.sentence)) {
          existing.contexts.unshift(ctx);
          existing.contexts = existing.contexts.slice(0, 8);
        }
        return existing;
      }
      const entry: VocabItem = {
        word: key,
        surfaceForm: payload.displayWord || payload.word,
        pos: looked.pos || '',
        meaning: looked.meaning || '',
        kaoyanCore: looked.kaoyanCore || '',
        tip: looked.tip || '',
        isHighFreq: Boolean(looked.isHighFreq),
        isSecondaryTrap: Boolean(looked.secondaryTrap),
        mastery: 'new',
        starred: false,
        note: '',
        clickCount: 1,
        reviewCount: 0,
        createdAt: now,
        lastClickedAt: now,
        contexts: ctx ? [ctx] : [],
      };
      store.vocab[key] = entry;
      return entry;
    });

    return { item, dict: { ...looked, inVocab: true } };
  },

  async updateVocab(
    word: string,
    payload: { mastery?: 'new' | 'learning' | 'mastered'; starred?: boolean; note?: string; reviewed?: boolean }
  ): Promise<{ item: VocabItem }> {
    const key = word.toLowerCase();
    const updated = updateStore((store) => {
      const item = store.vocab[key];
      if (!item) throw new Error('Vocab item not found');
      if (payload.mastery) item.mastery = payload.mastery;
      if (typeof payload.starred === 'boolean') item.starred = payload.starred;
      if (typeof payload.note === 'string') item.note = payload.note;
      if (payload.reviewed) {
        item.reviewCount = (item.reviewCount || 0) + 1;
        item.lastReviewedAt = new Date().toISOString();
      }
      return { ...item };
    });
    return { item: updated };
  },

  async deleteVocab(word: string): Promise<{ ok: boolean }> {
    const key = word.toLowerCase();
    updateStore((store) => {
      delete store.vocab[key];
    });
    return { ok: true };
  },

  async getSentences(): Promise<{ items: SentenceItem[] }> {
    const store = getStore();
    const items = [...(store.sentences || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return { items };
  },

  async analyzeSentence(sentence: string): Promise<{ analysis: SentenceAnalysis }> {
    return { analysis: analyzeSentence(sentence) };
  },

  async saveSentence(payload: {
    sentence: string;
    year?: number;
    sectionId?: string;
    sectionLabel?: string;
    paragraphIndex?: number;
    paragraphTranslation?: string;
    note?: string;
  }): Promise<{ item: SentenceItem; alreadyExists: boolean }> {
    const clean = (payload.sentence || '').trim();
    const analysis = analyzeSentence(clean);
    const now = new Date().toISOString();

    return updateStore((store) => {
      const existing = store.sentences.find((s) => s.sentence === clean && s.year === (payload.year ?? null));
      if (existing) {
        if (typeof payload.note === 'string' && payload.note.trim()) existing.note = payload.note.trim();
        return { item: { ...existing }, alreadyExists: true };
      }
      const item: SentenceItem = {
        id: `sent-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sentence: clean,
        year: payload.year ?? null,
        sectionId: payload.sectionId || '',
        sectionLabel: payload.sectionLabel || '',
        paragraphIndex: payload.paragraphIndex ?? null,
        paragraphTranslation: payload.paragraphTranslation || '',
        note: payload.note || '',
        mastered: false,
        starred: false,
        analysis,
        createdAt: now,
      };
      store.sentences.unshift(item);
      return { item, alreadyExists: false };
    });
  },

  async updateSentence(
    id: string,
    payload: { note?: string; mastered?: boolean; starred?: boolean }
  ): Promise<{ item: SentenceItem }> {
    const updated = updateStore((store) => {
      const item = store.sentences.find((s) => s.id === id);
      if (!item) throw new Error('Sentence not found');
      if (typeof payload.note === 'string') item.note = payload.note;
      if (typeof payload.mastered === 'boolean') item.mastered = payload.mastered;
      if (typeof payload.starred === 'boolean') item.starred = payload.starred;
      return { ...item };
    });
    return { item: updated };
  },

  async deleteSentence(id: string): Promise<{ ok: boolean }> {
    updateStore((store) => {
      store.sentences = store.sentences.filter((s) => s.id !== id);
    });
    return { ok: true };
  },

  async saveDraft(year: number, partial: Partial<ExamDraft>): Promise<{ draft: ExamDraft }> {
    const yrKey = String(year);
    const draft = updateStore((store) => {
      const prev: ExamDraft = store.drafts[yrKey] || {
        answers: {},
        subjective: { translation: '', writingA: '', writingB: '' },
        eliminated: {},
        flagged: [],
        elapsedSeconds: 0,
        submittedScopes: {},
      };
      const mergedAnswers = partial.answers
        ? { ...(prev.answers || {}), ...partial.answers }
        : prev.answers;
      store.drafts[yrKey] = {
        ...prev,
        answers: mergedAnswers,
        subjective: partial.subjective !== undefined ? { ...prev.subjective, ...partial.subjective } : prev.subjective,
        eliminated: partial.eliminated !== undefined ? { ...(prev.eliminated || {}), ...partial.eliminated } : prev.eliminated,
        flagged: partial.flagged !== undefined ? partial.flagged : prev.flagged,
        elapsedSeconds: typeof partial.elapsedSeconds === 'number' ? Math.max(prev.elapsedSeconds || 0, partial.elapsedSeconds) : prev.elapsedSeconds,
        updatedAt: new Date().toISOString(),
      };
      return store.drafts[yrKey];
    });
    return { draft };
  },

  async submitExam(
    year: number,
    payload: { scope: string; answers: Record<string, string>; elapsedSeconds: number }
  ): Promise<{ attempt: AttemptRecord; unlockedScopes: string[]; aiReport: AIReport }> {
    const [{ byYear }, dict] = await Promise.all([loadExams(), loadDict()]);
    const exam = byYear[year];
    if (!exam) throw new Error('Exam not found');

    const { scope = 'all', answers = {}, elapsedSeconds = 0 } = payload;
    const qMap = getExamQuestionMap(exam);

    let targetQNums: number[] = [];
    if (scope === 'all') targetQNums = Array.from({ length: 45 }, (_, i) => i + 1);
    else if (scope === 'cloze') targetQNums = Array.from({ length: 20 }, (_, i) => i + 1);
    else if (scope === 'text-1') targetQNums = [21, 22, 23, 24, 25];
    else if (scope === 'text-2') targetQNums = [26, 27, 28, 29, 30];
    else if (scope === 'text-3') targetQNums = [31, 32, 33, 34, 35];
    else if (scope === 'text-4') targetQNums = [36, 37, 38, 39, 40];
    else if (scope === 'partB') targetQNums = [41, 42, 43, 44, 45];
    else throw new Error('Invalid scope');

    const now = new Date().toISOString();
    const details: AttemptRecord['details'] = [];
    let correctCount = 0;
    let answeredCount = 0;
    let scoreEarned = 0;
    let scorePossible = 0;

    for (const qn of targetQNums) {
      const meta = qMap[qn];
      const userAns = (answers[String(qn)] || '').toUpperCase();
      const isCorrect = userAns === meta.answer;
      if (userAns) answeredCount++;
      if (isCorrect) {
        correctCount++;
        scoreEarned += meta.points;
      }
      scorePossible += meta.points;
      details.push({
        questionNumber: qn,
        userAnswer: userAns || null,
        correctAnswer: meta.answer,
        isCorrect,
        points: meta.points,
        section: meta.section,
        questionType: meta.questionType,
      });
    }

    scoreEarned = Math.round(scoreEarned * 10) / 10;
    scorePossible = Math.round(scorePossible * 10) / 10;
    const accuracy = targetQNums.length > 0 ? Math.round((correctCount / targetQNums.length) * 100) : 0;

    const yrKey = String(year);
    let attemptRecord!: AttemptRecord;
    let unlockedScopes: string[] = [];

    updateStore((store) => {
      const prevRound = store.attempts.filter((a) => a.year === year && a.scope === scope).length;
      attemptRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        year,
        scope,
        scopeLabel: SCOPE_LABELS[scope] || scope,
        round: prevRound + 1,
        submittedAt: now,
        elapsedSeconds,
        totalQuestions: targetQNums.length,
        answeredCount,
        correctCount,
        accuracy,
        scoreEarned,
        scorePossible,
        details,
      };
      store.attempts.push(attemptRecord);

      for (const d of details) {
        store.questionLogs.push({
          id: `ql-${Date.now()}-${year}-${d.questionNumber}-${Math.random().toString(36).slice(2, 5)}`,
          attemptId: attemptRecord.id,
          timestamp: now,
          year,
          round: attemptRecord.round,
          section: d.section,
          questionNumber: d.questionNumber,
          questionType: d.questionType,
          userAnswer: d.userAnswer,
          correctAnswer: d.correctAnswer,
          isCorrect: d.isCorrect,
        });
      }

      const currentUnlocked = new Set(store.unlockedTranslations[yrKey] || []);
      if (scope === 'all') {
        ['cloze', 'text-1', 'text-2', 'text-3', 'text-4', 'partB', 'translation'].forEach((s) => currentUnlocked.add(s));
      } else {
        currentUnlocked.add(scope);
      }
      store.unlockedTranslations[yrKey] = [...currentUnlocked];
      unlockedScopes = store.unlockedTranslations[yrKey];

      const draft: ExamDraft = store.drafts[yrKey] || {
        answers: {},
        subjective: { translation: '', writingA: '', writingB: '' },
        eliminated: {},
        flagged: [],
        elapsedSeconds: 0,
        submittedScopes: {},
      };
      draft.answers = { ...draft.answers, ...answers };
      draft.elapsedSeconds = elapsedSeconds;
      draft.submittedScopes = { ...(draft.submittedScopes || {}), [scope]: attemptRecord.id };
      if (scope === 'all') {
        for (const s of ['cloze', 'text-1', 'text-2', 'text-3', 'text-4', 'partB']) {
          draft.submittedScopes[s] = attemptRecord.id;
        }
      }
      store.drafts[yrKey] = draft;
    });

    const aiReport = await generateAIDiagnosticReport(getStore(), byYear, dict.entries, attemptRecord);
    updateStore((store) => {
      store.aiReports.unshift(aiReport);
      store.aiReports = store.aiReports.slice(0, 50);
    }, true);

    return { attempt: attemptRecord, unlockedScopes, aiReport };
  },

  async startNewRound(year: number): Promise<{ draft: ExamDraft }> {
    const yrKey = String(year);
    const draft = updateStore((store) => {
      const prev = store.drafts[yrKey];
      store.drafts[yrKey] = {
        answers: {},
        subjective: prev?.subjective || { translation: '', writingA: '', writingB: '' },
        eliminated: {},
        flagged: [],
        elapsedSeconds: 0,
        submittedScopes: {},
        updatedAt: new Date().toISOString(),
      };
      return store.drafts[yrKey];
    });
    return { draft };
  },

  async getAILog(): Promise<{
    analytics: AnalyticsData;
    reports: AIReport[];
    attempts: AttemptRecord[];
    questionLogs: QuestionLogEntry[];
    settings: { targetScore: number; aiProvider: string; hasApiKey: boolean; aiModel: string };
  }> {
    const [{ byYear }, dict] = await Promise.all([loadExams(), loadDict()]);
    const store = getStore();
    const analytics = computeAnalytics(store, byYear, dict.entries);
    return {
      analytics,
      reports: store.aiReports || [],
      attempts: [...(store.attempts || [])].reverse(),
      questionLogs: [...(store.questionLogs || [])].reverse().slice(0, 450),
      settings: {
        targetScore: store.settings?.targetScore || 75,
        aiProvider: store.settings?.aiProvider || 'local',
        hasApiKey: Boolean(store.settings?.aiApiKey),
        aiModel: store.settings?.aiModel || '',
      },
    };
  },

  async generateAILog(): Promise<{ report: AIReport; analytics: AnalyticsData }> {
    const [{ byYear }, dict] = await Promise.all([loadExams(), loadDict()]);
    const report = await generateAIDiagnosticReport(getStore(), byYear, dict.entries, null);
    updateStore((s) => {
      s.aiReports.unshift(report);
      s.aiReports = s.aiReports.slice(0, 50);
    });
    const analytics = computeAnalytics(getStore(), byYear, dict.entries);
    return { report, analytics };
  },

  async getReference(): Promise<{ reference: KaoyanReference; checks: Record<string, boolean> }> {
    const reference = await loadReference();
    const store = getStore();
    return { reference, checks: store.referenceChecks || {} };
  },

  async toggleReferenceCheck(key: string, checked: boolean): Promise<{ checks: Record<string, boolean> }> {
    const checks = updateStore((store) => {
      if (!store.referenceChecks) store.referenceChecks = {};
      if (checked) store.referenceChecks[key] = true;
      else delete store.referenceChecks[key];
      return { ...store.referenceChecks };
    });
    return { checks };
  },

  async updateSettings(payload: {
    targetScore?: number;
    aiProvider?: string;
    aiApiKey?: string;
    aiModel?: string;
  }): Promise<{ settings: { targetScore: number; aiProvider: string; hasApiKey: boolean; aiModel: string } }> {
    const settings = updateStore((store) => {
      if (typeof payload.targetScore === 'number' && payload.targetScore >= 30 && payload.targetScore <= 100) {
        store.settings.targetScore = payload.targetScore;
      }
      if (payload.aiProvider && ['local', 'openai', 'gemini'].includes(payload.aiProvider)) {
        store.settings.aiProvider = payload.aiProvider as 'local' | 'openai' | 'gemini';
      }
      if (typeof payload.aiApiKey === 'string') {
        store.settings.aiApiKey = payload.aiApiKey.trim();
      }
      if (typeof payload.aiModel === 'string') {
        store.settings.aiModel = payload.aiModel.trim();
      }
      return store.settings;
    });
    return {
      settings: {
        targetScore: settings.targetScore,
        aiProvider: settings.aiProvider,
        hasApiKey: Boolean(settings.aiApiKey),
        aiModel: settings.aiModel,
      },
    };
  },

  exportBackup(): string {
    return JSON.stringify(getStore(), null, 2);
  },

  importBackup(jsonStr: string): void {
    const parsed = JSON.parse(jsonStr) as Partial<UserStore>;
    if (!parsed || typeof parsed !== 'object') throw new Error('无效的备份文件');
    const merged = normalizeStore(parsed);
    saveStore(merged, true);
  },

  async syncWithCloudUser(user: CloudUser, mergeGuest = false): Promise<void> {
    const guestSnapshot = mergeGuest ? (readRawKey(GUEST_STORAGE_KEY) || readRawKey(LEGACY_STORAGE_KEY)) : null;
    activeUserId = user.id;
    storeCache = null;

    cloudSync.setStatus('syncing', { lastError: null });
    try {
      const { state: cloudRaw, updatedAt, revision } = await cloudSync.fetchEnglishState();
      lastKnownRevision = revision;
      const cloudStore = cloudRaw ? normalizeStore(cloudRaw as Partial<UserStore>) : null;
      const localCachedUser = readRawKey(currentStorageKey());

      let finalStore: UserStore;
      let shouldPush = false;

      if (cloudStore) {
        finalStore = localCachedUser ? mergeStores(cloudStore, localCachedUser) : cloudStore;
        if (localCachedUser && hasAnyUserData(localCachedUser)) shouldPush = true;
      } else if (localCachedUser && hasAnyUserData(localCachedUser)) {
        finalStore = localCachedUser;
        shouldPush = true;
      } else {
        finalStore = structuredClone(DEFAULT_STORE);
      }

      if (mergeGuest && guestSnapshot && hasAnyUserData(guestSnapshot)) {
        finalStore = mergeStores(finalStore, guestSnapshot);
        shouldPush = true;
      }

      storeCache = finalStore;
      try {
        localStorage.setItem(currentStorageKey(), JSON.stringify(finalStore));
      } catch {
        // ignore
      }

      if (shouldPush || !cloudStore) {
        await pushWithConflictMerge(false);
      } else {
        cloudSync.setStatus('synced', { lastSyncedAt: updatedAt || new Date().toISOString(), lastError: null });
      }
      window.dispatchEvent(new CustomEvent('kaoyan-cloud-updated'));
    } catch (err) {
      cloudSync.setStatus('error', { lastError: err instanceof Error ? err.message : '云端拉取失败' });
      storeCache = readRawKey(currentStorageKey()) || structuredClone(DEFAULT_STORE);
      window.dispatchEvent(new CustomEvent('kaoyan-cloud-updated'));
    }
  },

  async forcePushToCloud(): Promise<void> {
    if (!activeUserId || !cloudSync.user) return;
    await pullLatestFromCloud(true);
    await pushWithConflictMerge(false);
  },

  switchToGuestMode(): void {
    if (syncTimer) {
      window.clearTimeout(syncTimer);
      syncTimer = null;
    }
    pendingDirty = false;
    lastKnownRevision = 0;
    activeUserId = null;
    storeCache = null;
    window.dispatchEvent(new CustomEvent('kaoyan-cloud-updated'));
  },
};
