import type { DictResult, MatchedPhrase } from './types';

export interface PhraseEntryRaw {
  p: string;
  m: string;
  g: string;
  e?: string;
}

interface CompiledContiguous {
  entry: PhraseEntryRaw;
  tokens: string[];
}

interface CompiledGapped {
  entry: PhraseEntryRaw;
  left: string[];
  right: string[];
  maxGap: number;
}

export interface PhraseIndex {
  byFirstWord: Map<string, CompiledContiguous[]>;
  gappedByFirst: Map<string, CompiledGapped[]>;
  exactKey: Map<string, PhraseEntryRaw>;
}

export const WORD_TOKEN_RE = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;

export const FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'by', 'from', 'with',
  'up', 'out', 'off', 'down', 'over', 'into', 'onto', 'about', 'as', 'than',
  'or', 'and', 'but', 'not', 'no', 'so', 'if', 'is', 'am', 'are', 'was', 'were',
  'be', 'been', 'being',
]);

function normalizeToken(tok: string): string {
  return tok.toLowerCase().replace(/[’‘]/g, "'").replace(/'s$/i, '');
}

function splitPatternWords(raw: string): string[] {
  return (raw.toLowerCase().match(/[a-z]+(?:['-][a-z]+)*/g) || []);
}

export function buildPhraseIndex(
  list: PhraseEntryRaw[],
  lemmatize: (word: string) => string
): PhraseIndex {
  const byFirstWord = new Map<string, CompiledContiguous[]>();
  const gappedByFirst = new Map<string, CompiledGapped[]>();
  const exactKey = new Map<string, PhraseEntryRaw>();

  for (const entry of list) {
    if (entry.p.includes('...')) {
      const parts = entry.p.split('...').map((s) => splitPatternWords(s)).filter((a) => a.length > 0);
      if (parts.length !== 2) continue;
      const [left, right] = parts;
      const compiled: CompiledGapped = { entry, left, right, maxGap: 4 };
      const keys = new Set([left[0], lemmatize(left[0])]);
      for (const k of keys) {
        const arr = gappedByFirst.get(k);
        if (arr) arr.push(compiled);
        else gappedByFirst.set(k, [compiled]);
      }
      exactKey.set(entry.p.toLowerCase(), entry);
    } else {
      const tokens = splitPatternWords(entry.p);
      if (tokens.length < 2) continue;
      const compiled: CompiledContiguous = { entry, tokens };
      const keys = new Set([tokens[0], lemmatize(tokens[0])]);
      for (const k of keys) {
        const arr = byFirstWord.get(k);
        if (arr) arr.push(compiled);
        else byFirstWord.set(k, [compiled]);
      }
      exactKey.set(tokens.join(' '), entry);
      const lemKey = tokens.map(lemmatize).join(' ');
      if (!exactKey.has(lemKey)) exactKey.set(lemKey, entry);
    }
  }

  return { byFirstWord, gappedByFirst, exactKey };
}

function tokenMatches(
  tokNorm: string,
  tokLemma: string,
  patTok: string,
  lemmatize: (w: string) => string
): boolean {
  if (tokNorm === patTok || tokLemma === patTok) return true;
  const patLem = lemmatize(patTok);
  return tokLemma === patLem || tokNorm === patLem;
}

interface SentenceWordSpan {
  raw: string;
  norm: string;
  lemma: string;
  start: number;
  end: number;
}

function extractSentenceWords(sentence: string, lemmatize: (w: string) => string): SentenceWordSpan[] {
  const spans: SentenceWordSpan[] = [];
  const re = new RegExp(WORD_TOKEN_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence)) !== null) {
    const raw = m[0];
    const norm = normalizeToken(raw);
    spans.push({
      raw,
      norm,
      lemma: lemmatize(norm),
      start: m.index,
      end: m.index + raw.length,
    });
  }
  return spans;
}

/**
 * Plan A: Context-aware phrase detection around the clicked word inside a sentence.
 * Runs in < 0.2ms on a single sentence without touching or bloating the page DOM.
 */
export function detectContextPhrases(
  sentence: string,
  clickedWordIndex: number,
  clickedWordHint: string,
  lemmatize: (w: string) => string,
  index: PhraseIndex,
  savedVocab: Record<string, unknown>
): MatchedPhrase[] {
  const spans = extractSentenceWords(sentence, lemmatize);
  if (spans.length < 2) return [];

  // Guard index alignment (fallback to first matching word if index missing)
  let targetIdx = clickedWordIndex;
  const hintNorm = normalizeToken(clickedWordHint);
  if (targetIdx < 0 || targetIdx >= spans.length || (hintNorm && spans[targetIdx].norm !== hintNorm && spans[targetIdx].lemma !== lemmatize(hintNorm))) {
    const foundIdx = spans.findIndex((s) => s.norm === hintNorm || s.lemma === lemmatize(hintNorm));
    if (foundIdx === -1) return [];
    targetIdx = foundIdx;
  }

  const hits: Array<{ score: number; item: MatchedPhrase }> = [];
  const seen = new Set<string>();

  // 1. Contiguous multi-word phrases covering targetIdx
  const minStart = Math.max(0, targetIdx - 5);
  for (let start = minStart; start <= targetIdx; start++) {
    const sp = spans[start];
    const candidates = [
      ...(index.byFirstWord.get(sp.norm) || []),
      ...(sp.lemma !== sp.norm ? index.byFirstWord.get(sp.lemma) || [] : []),
    ];
    for (const cand of candidates) {
      const len = cand.tokens.length;
      const end = start + len - 1;
      if (end < targetIdx || end >= spans.length) continue;
      if (seen.has(cand.entry.p)) continue;

      // Ensure no hard clause punctuation (.,;:) interrupts inside a contiguous phrase
      const betweenText = sentence.slice(spans[start].start, spans[end].end);
      if (/[.;:!?()]/.test(betweenText)) continue;

      let ok = true;
      for (let k = 0; k < len; k++) {
        if (!tokenMatches(spans[start + k].norm, spans[start + k].lemma, cand.tokens[k], lemmatize)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        seen.add(cand.entry.p);
        const surface = spans.slice(start, end + 1).map((s) => s.raw).join(' ');
        hits.push({
          score: len * 10 + 5,
          item: {
            phrase: cand.entry.p,
            surface,
            meaning: cand.entry.m,
            group: cand.entry.g,
            example: cand.entry.e,
            inVocab: Boolean(savedVocab[cand.entry.p]),
          },
        });
      }
    }
  }

  // 2. Splittable / gapped phrases (e.g., "take ... into account", "prevent ... from")
  const minGapStart = Math.max(0, targetIdx - 6);
  for (let start = minGapStart; start <= targetIdx; start++) {
    const sp = spans[start];
    const candidates = [
      ...(index.gappedByFirst.get(sp.norm) || []),
      ...(sp.lemma !== sp.norm ? index.gappedByFirst.get(sp.lemma) || [] : []),
    ];
    for (const cand of candidates) {
      if (seen.has(cand.entry.p)) continue;
      const lLen = cand.left.length;
      const rLen = cand.right.length;
      if (start + lLen >= spans.length) continue;

      let leftOk = true;
      for (let k = 0; k < lLen; k++) {
        if (!tokenMatches(spans[start + k].norm, spans[start + k].lemma, cand.left[k], lemmatize)) {
          leftOk = false;
          break;
        }
      }
      if (!leftOk) continue;

      // Try gap length 1..maxGap words
      for (let gap = 1; gap <= cand.maxGap; gap++) {
        const rStart = start + lLen + gap;
        const rEnd = rStart + rLen - 1;
        if (rEnd >= spans.length) break;

        // Require clicked word to be part of left OR right anchor (not random middle noun)
        const inLeft = targetIdx >= start && targetIdx < start + lLen;
        const inRight = targetIdx >= rStart && targetIdx <= rEnd;
        if (!inLeft && !inRight) continue;

        const rawBetween = sentence.slice(spans[start].start, spans[rEnd].end);
        if (/[.;:!?]/.test(rawBetween)) break;

        let rightOk = true;
        for (let k = 0; k < rLen; k++) {
          if (!tokenMatches(spans[rStart + k].norm, spans[rStart + k].lemma, cand.right[k], lemmatize)) {
            rightOk = false;
            break;
          }
        }
        if (rightOk) {
          seen.add(cand.entry.p);
          const leftStr = spans.slice(start, start + lLen).map((s) => s.raw).join(' ');
          const rightStr = spans.slice(rStart, rEnd + 1).map((s) => s.raw).join(' ');
          hits.push({
            score: (lLen + rLen) * 10 + 2,
            item: {
              phrase: cand.entry.p,
              surface: `${leftStr} ... ${rightStr}`,
              meaning: cand.entry.m,
              group: cand.entry.g,
              example: cand.entry.e,
              inVocab: Boolean(savedVocab[cand.entry.p]),
            },
          });
          break;
        }
      }
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 2).map((h) => h.item);
}

/**
 * Plan B: Free multi-word phrase selection lookup (2–7 words).
 * 1) Exact / lemmatized match in Kaoyan phrase dictionary (contiguous or gapped)
 * 2) Otherwise resolves constituent words via Kaoyan dictionary + highlights any sub-phrase
 */
export function resolveFreePhrase(
  selectedText: string,
  lemmatize: (w: string) => string,
  index: PhraseIndex,
  resolveWord: (w: string) => DictResult,
  savedVocab: Record<string, unknown>
): DictResult {
  const cleanSurface = selectedText.replace(/\s+/g, ' ').trim();
  const spans = extractSentenceWords(cleanSurface, lemmatize);
  const normKey = spans.map((s) => s.norm).join(' ');
  const lemKey = spans.map((s) => s.lemma).join(' ');

  // 1. Direct contiguous dictionary hit
  const exact = index.exactKey.get(normKey) || index.exactKey.get(lemKey);
  if (exact) {
    return {
      word: exact.p,
      lemma: exact.p,
      displayWord: cleanSurface,
      pos: '词组',
      phraseGroup: exact.g,
      meaning: exact.m,
      kaoyanCore: exact.m,
      tip: exact.e ? `例句：${exact.e}` : `考研真题高频${exact.g}，建议整组记忆搭配。`,
      isHighFreq: true,
      isPhrase: true,
      inVocab: Boolean(savedVocab[exact.p]),
    };
  }

  // 2. Gapped phrase match covering the whole selection (e.g., "take it into account")
  if (spans.length >= 3) {
    const firstCandidates = [
      ...(index.gappedByFirst.get(spans[0].norm) || []),
      ...(spans[0].lemma !== spans[0].norm ? index.gappedByFirst.get(spans[0].lemma) || [] : []),
    ];
    for (const cand of firstCandidates) {
      const lLen = cand.left.length;
      const rLen = cand.right.length;
      if (lLen + rLen >= spans.length) continue;
      const leftOk = cand.left.every((t, k) => tokenMatches(spans[k].norm, spans[k].lemma, t, lemmatize));
      const rStart = spans.length - rLen;
      const rightOk = cand.right.every((t, k) => tokenMatches(spans[rStart + k].norm, spans[rStart + k].lemma, t, lemmatize));
      if (leftOk && rightOk) {
        return {
          word: cand.entry.p,
          lemma: cand.entry.p,
          displayWord: cleanSurface,
          pos: '词组',
          phraseGroup: cand.entry.g,
          meaning: cand.entry.m,
          kaoyanCore: cand.entry.m,
          tip: cand.entry.e ? `例句：${cand.entry.e}` : '考研真题高频可拆分短语，建议按整体结构记忆。',
          isHighFreq: true,
          isPhrase: true,
          inVocab: Boolean(savedVocab[cand.entry.p]),
        };
      }
    }
  }

  // 3. Custom / compositional multi-word phrase: detect any sub-phrases + word-by-word Kaoyan breakdown
  const subMatches: MatchedPhrase[] = [];
  const subSeen = new Set<string>();
  for (let i = 0; i < spans.length; i++) {
    const found = detectContextPhrases(cleanSurface, i, spans[i].raw, lemmatize, index, savedVocab);
    for (const f of found) {
      if (!subSeen.has(f.phrase)) {
        subSeen.add(f.phrase);
        subMatches.push(f);
      }
    }
  }

  const parts = spans.map((s) => resolveWord(s.raw));
  const summaryMeaning = parts
    .map((p) => {
      const shortM = (p.kaoyanCore || p.meaning || '').split(/[；;，,]/)[0].trim();
      return `${p.displayWord || p.word}（${shortM || '…'}）`;
    })
    .join(' + ');

  const key = normKey || cleanSurface.toLowerCase();
  return {
    word: key,
    lemma: key,
    displayWord: cleanSurface,
    pos: '词组',
    phraseGroup: '自选短语搭配',
    meaning: summaryMeaning,
    kaoyanCore: summaryMeaning,
    tip: '真题上下文自选短语，可一键收入生词本并添加个人语境笔记。',
    parts,
    isPhrase: true,
    matchedPhrases: subMatches.slice(0, 2),
    inVocab: Boolean(savedVocab[key]),
  };
}
