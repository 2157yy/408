import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  BrainCircuit,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Link2,
  Lock,
  RotateCcw,
  Send,
  Sparkles,
  Strikethrough,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { AIReport, AttemptRecord, DictResult, ExamDraft, ExamPaper, MatchedPhrase } from '../types';
import { DictPopover } from './DictPopover';
import { ExamTimer } from './ExamTimer';
import { InteractiveText, type SentenceClickPayload, type WordClickPayload } from './InteractiveText';
import { SentenceCollectModal } from './SentenceCollectModal';

interface ExamViewProps {
  year: number;
  onBack: () => void;
  onOpenAILog: () => void;
  onToast: (msg: string) => void;
  onDataChanged: () => void;
}

function countWords(text: string) {
  const m = (text || '').trim().match(/[A-Za-z0-9'-]+/g);
  return m ? m.length : 0;
}

export const ExamView: React.FC<ExamViewProps> = ({
  year,
  onBack,
  onOpenAILog,
  onToast,
  onDataChanged,
}) => {
  const [exam, setExam] = useState<ExamPaper | null>(null);
  const [draft, setDraft] = useState<ExamDraft>({
    answers: {},
    subjective: { translation: '', writingA: '', writingB: '' },
    eliminated: {},
    flagged: [],
    elapsedSeconds: 0,
    submittedScopes: {},
  });
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [unlockedScopes, setUnlockedScopes] = useState<string[]>([]);
  const [savedVocabSet, setSavedVocabSet] = useState<Set<string>>(new Set());
  const [savedSentenceSet, setSavedSentenceSet] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  // Translation visibility ALWAYS defaults to hidden (false) on open, even after unlocked!
  const [visibleTranslations, setVisibleTranslations] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<'word' | 'sentence'>('word');
  const [timerInitialSeconds, setTimerInitialSeconds] = useState(0);
  const [timerResetNonce, setTimerResetNonce] = useState(0);
  const [focusedClozeQ, setFocusedClozeQ] = useState<number | null>(null);
  const [submittingScope, setSubmittingScope] = useState<string | null>(null);
  const [latestAIReport, setLatestAIReport] = useState<AIReport | null>(null);

  // Dictionary popover state
  const [dictState, setDictState] = useState<{
    data: DictResult | null;
    loading: boolean;
    rect: DOMRect | null;
    sentence: string;
    sectionId: string;
    sectionLabel: string;
    paragraphIndex: number;
    paragraphTranslation: string;
    starred: boolean;
  }>({
    data: null,
    loading: false,
    rect: null,
    sentence: '',
    sectionId: '',
    sectionLabel: '',
    paragraphIndex: 0,
    paragraphTranslation: '',
    starred: false,
  });

  // Sentence collect modal state
  const [sentenceModal, setSentenceModal] = useState<SentenceClickPayload | null>(null);

  // Plan B: Free multi-word phrase selection pill state
  const [selectionPill, setSelectionPill] = useState<{
    text: string;
    rect: DOMRect;
    sentence: string;
    sectionLabel: string;
  } | null>(null);

  const paperSheetRef = useRef<HTMLElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const loadedRef = useRef(false);
  const dirtyDraftRef = useRef(false);
  const secsRef = useRef(0);

  // Mark exam active so background cloud polls pause while user is solving
  useEffect(() => {
    api.setExamActive(true);
    return () => {
      api.setExamActive(false);
    };
  }, []);

  // Load exam paper & user state
  useEffect(() => {
    let alive = true;
    loadedRef.current = false;
    dirtyDraftRef.current = false;
    setLoading(true);
    setVisibleTranslations({});
    setLatestAIReport(null);
    api.getExam(year).then((res) => {
      if (!alive) return;
      setExam(res.exam);
      setDraft(res.draft);
      const initSec = res.draft.elapsedSeconds || 0;
      secsRef.current = initSec;
      setTimerInitialSeconds(initSec);
      setTimerResetNonce((n) => n + 1);
      setAttempts(res.attempts);
      setUnlockedScopes(res.unlockedScopes || []);
      setSavedVocabSet(new Set(res.savedVocabWords || []));
      setSavedSentenceSet(new Set(res.savedSentences || []));
      loadedRef.current = true;
      setLoading(false);
    }).catch((err) => {
      if (alive) {
        onToast(`加载 ${year} 真题失败：${err.message}`);
        setLoading(false);
      }
    });
    return () => { alive = false; };
  }, [year, onToast]);

  // Keyboard shortcut: press 's' (outside inputs) to toggle Word vs Sentence mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setMode((m) => (m === 'word' ? 'sentence' : 'word'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounced auto-save draft to persistent store
  const scheduleDraftSave = useCallback(
    (nextDraft: ExamDraft) => {
      dirtyDraftRef.current = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        dirtyDraftRef.current = false;
        api.saveDraft(year, { ...nextDraft, elapsedSeconds: secsRef.current }).catch(() => {});
      }, 360);
    },
    [year]
  );

  // Flush unsaved draft only if user actually edited something before leaving
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (!loadedRef.current || !dirtyDraftRef.current) return;
      dirtyDraftRef.current = false;
      api.saveDraft(year, { ...draftRef.current, elapsedSeconds: secsRef.current }).catch(() => {});
    };
  }, [year]);

  // Cloze option lookup map for inline blank pills
  const clozeOptionMap = useMemo(() => {
    const map: Record<number, Record<string, string>> = {};
    if (!exam) return map;
    for (const q of exam.cloze.questions) {
      map[q.number] = {};
      for (const o of q.options) map[q.number][o.label] = o.text;
    }
    return map;
  }, [exam]);

  // Determine which scopes are currently graded on this active round
  const isScopeGraded = useCallback(
    (scope: string) => Boolean(draft.submittedScopes?.[scope] || draft.submittedScopes?.all),
    [draft.submittedScopes]
  );

  const clozeGradedMap = useMemo(() => {
    const map: Record<number, { isCorrect: boolean; correctAnswer: string }> = {};
    if (!exam || !isScopeGraded('cloze')) return map;
    for (const q of exam.cloze.questions) {
      const userAns = (draft.answers[String(q.number)] || '').toUpperCase();
      map[q.number] = { isCorrect: userAns === q.answer, correctAnswer: q.answer };
    }
    return map;
  }, [exam, draft.answers, isScopeGraded]);

  // Handlers
  const handleSelectAnswer = (qNum: number, label: string, scope: string) => {
    if (isScopeGraded(scope)) return; // lock answers after grading this round until user starts new round
    const next: ExamDraft = {
      ...draft,
      answers: { ...draft.answers, [String(qNum)]: label },
    };
    setDraft(next);
    scheduleDraftSave(next);
  };

  const handleToggleEliminate = (qNum: number, label: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const key = String(qNum);
    const cur = new Set(draft.eliminated?.[key] || []);
    if (cur.has(label)) cur.delete(label);
    else cur.add(label);
    const next: ExamDraft = {
      ...draft,
      eliminated: { ...(draft.eliminated || {}), [key]: [...cur] },
    };
    setDraft(next);
    scheduleDraftSave(next);
  };

  const handleSubjectiveChange = (field: 'translation' | 'writingA' | 'writingB', val: string) => {
    const next: ExamDraft = {
      ...draft,
      subjective: { ...(draft.subjective || { translation: '', writingA: '', writingB: '' }), [field]: val },
    };
    setDraft(next);
    scheduleDraftSave(next);
  };

  // Plan B: Detect multi-word (2–7 English words) drag/touch selection inside the exam sheet
  useEffect(() => {
    if (mode !== 'word') {
      setSelectionPill(null);
      return;
    }

    let selTimer: number | null = null;

    const evaluateSelection = () => {
      const sheet = paperSheetRef.current;
      if (!sheet) return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelectionPill(null);
        return;
      }

      const raw = sel.toString().replace(/\s+/g, ' ').trim();
      if (!raw || raw.length > 85 || /[\r\n]/.test(sel.toString())) {
        setSelectionPill(null);
        return;
      }

      // Must contain 2 to 7 English words and live inside our interactive exam text
      const words = raw.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [];
      if (words.length < 2 || words.length > 7) {
        setSelectionPill(null);
        return;
      }

      const range = sel.getRangeAt(0);
      const commonNode = range.commonAncestorContainer;
      const hostEl = commonNode.nodeType === Node.ELEMENT_NODE
        ? (commonNode as HTMLElement)
        : commonNode.parentElement;
      if (!hostEl || !sheet.contains(hostEl)) {
        setSelectionPill(null);
        return;
      }
      if (hostEl.closest('textarea, input, button.option-btn, .dict-popover')) {
        // Allow selection inside option text spans, skip textareas/inputs/popover
        if (hostEl.closest('textarea, input, .dict-popover')) {
          setSelectionPill(null);
          return;
        }
      }
      const itxRoot = hostEl.closest('.itx-root') as HTMLElement | null;
      if (!itxRoot) {
        setSelectionPill(null);
        return;
      }

      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setSelectionPill(null);
        return;
      }

      const sentEl = hostEl.closest('.sentence-unit') as HTMLElement | null;
      const sentenceText = (sentEl?.textContent || itxRoot.textContent || raw)
        .replace(/[★☆]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const sectionLabel = itxRoot.dataset.sectionLabel || `${year}年真题`;

      setSelectionPill({
        text: raw,
        rect,
        sentence: sentenceText,
        sectionLabel,
      });
    };

    const onMouseUp = () => {
      if (selTimer) window.clearTimeout(selTimer);
      selTimer = window.setTimeout(evaluateSelection, 20);
    };

    const onSelectionChange = () => {
      if (selTimer) window.clearTimeout(selTimer);
      selTimer = window.setTimeout(evaluateSelection, 260);
    };

    const onScrollOrKey = (e: Event) => {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape') return;
      setSelectionPill(null);
    };

    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('scroll', onScrollOrKey, { passive: true });
    window.addEventListener('keydown', onScrollOrKey);
    return () => {
      if (selTimer) window.clearTimeout(selTimer);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('scroll', onScrollOrKey);
      window.removeEventListener('keydown', onScrollOrKey);
    };
  }, [mode, year]);

  // Click any English word -> Plan A context-aware phrase detection + instant Kaoyan lookup
  const handleWordClick = useCallback(
    async (payload: WordClickPayload) => {
      setSelectionPill(null);
      setDictState({
        data: null,
        loading: true,
        rect: payload.rect,
        sentence: payload.sentence,
        sectionId: payload.sectionId,
        sectionLabel: payload.sectionLabel,
        paragraphIndex: payload.paragraphIndex,
        paragraphTranslation: payload.paragraphTranslation,
        starred: false,
      });
      try {
        const res = await api.clickWordInContext({
          word: payload.word,
          displayWord: payload.displayWord,
          wordIndex: payload.wordIndex,
          year,
          sectionLabel: payload.sectionLabel,
          sentence: payload.sentence,
        });
        setDictState({
          data: res.dict,
          loading: false,
          rect: payload.rect,
          sentence: payload.sentence,
          sectionId: payload.sectionId,
          sectionLabel: payload.sectionLabel,
          paragraphIndex: payload.paragraphIndex,
          paragraphTranslation: payload.paragraphTranslation,
          starred: Boolean(res.item?.starred),
        });
        if (res.autoSavedWord) {
          setSavedVocabSet((prev) => {
            const next = new Set(prev);
            next.add(payload.word);
            if (res.dict.lemma) next.add(res.dict.lemma);
            return next;
          });
          onDataChanged();
        }
      } catch {
        const looked = await api.lookupWord(payload.word).catch(() => null);
        setDictState((prev) => ({ ...prev, data: looked, loading: false }));
      }
    },
    [year, onDataChanged]
  );

  // Plan B: Click floating pill to look up free multi-word selected phrase
  const handleLookupSelectedPhrase = useCallback(async () => {
    if (!selectionPill) return;
    const { text, rect, sentence, sectionLabel } = selectionPill;
    setSelectionPill(null);
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
    setDictState({
      data: null,
      loading: true,
      rect,
      sentence,
      sectionId: 'phrase',
      sectionLabel,
      paragraphIndex: 0,
      paragraphTranslation: '',
      starred: false,
    });
    try {
      const result = await api.lookupPhrase(text);
      setDictState({
        data: result,
        loading: false,
        rect,
        sentence,
        sectionId: 'phrase',
        sectionLabel,
        paragraphIndex: 0,
        paragraphTranslation: '',
        starred: false,
      });
    } catch {
      setDictState((prev) => ({ ...prev, loading: false }));
    }
  }, [selectionPill]);

  // Save a context-matched Kaoyan phrase (Plan A) into 生词本
  const handleSaveMatchedPhrase = useCallback(
    async (mp: MatchedPhrase) => {
      try {
        await api.savePhrase({
          phrase: mp.phrase,
          surface: mp.surface,
          meaning: mp.meaning,
          group: mp.group,
          example: mp.example,
          isHighFreq: true,
          year,
          sectionLabel: dictState.sectionLabel,
          sentence: dictState.sentence,
        });
        setSavedVocabSet((prev) => new Set(prev).add(mp.phrase));
        setDictState((prev) => {
          if (!prev.data) return prev;
          return {
            ...prev,
            data: {
              ...prev.data,
              matchedPhrases: (prev.data.matchedPhrases || []).map((x) =>
                x.phrase === mp.phrase ? { ...x, inVocab: true } : x
              ),
            },
          };
        });
        onDataChanged();
        onToast(`已将词组 "${mp.phrase}" 收入《考研生词本》！`);
      } catch {
        onToast('收藏词组失败，请稍后重试');
      }
    },
    [year, dictState.sectionLabel, dictState.sentence, onDataChanged, onToast]
  );

  // Save the primary entry inside DictPopover (either a free selected phrase OR an unsaved function word)
  const handleSaveCurrentPopoverEntry = useCallback(async () => {
    const d = dictState.data;
    if (!d) return;
    try {
      if (d.isPhrase) {
        await api.savePhrase({
          phrase: d.lemma || d.word,
          surface: d.displayWord || d.word,
          meaning: d.kaoyanCore || d.meaning,
          group: d.phraseGroup || '自选短语',
          isHighFreq: Boolean(d.isHighFreq),
          year,
          sectionLabel: dictState.sectionLabel,
          sentence: dictState.sentence,
        });
        const key = (d.lemma || d.word).toLowerCase();
        setSavedVocabSet((prev) => new Set(prev).add(key));
        setDictState((prev) => (prev.data ? { ...prev, data: { ...prev.data, inVocab: true } } : prev));
        onDataChanged();
        onToast(`已将短语 "${d.displayWord || d.word}" 收入《考研生词本》！`);
      } else {
        const saved = await api.saveVocab({
          word: d.word,
          displayWord: d.displayWord || d.word,
          year,
          sectionLabel: dictState.sectionLabel,
          sentence: dictState.sentence,
        });
        setSavedVocabSet((prev) => {
          const next = new Set(prev);
          next.add(d.word);
          if (saved.dict.lemma) next.add(saved.dict.lemma);
          return next;
        });
        setDictState((prev) => (prev.data ? { ...prev, data: { ...prev.data, inVocab: true } } : prev));
        onDataChanged();
        onToast(`已将单词 "${d.lemma || d.word}" 收入《考研生词本》`);
      }
    } catch {
      onToast('收藏失败，请稍后重试');
    }
  }, [dictState.data, dictState.sectionLabel, dictState.sentence, year, onDataChanged, onToast]);

  const handleSentenceClick = useCallback((payload: SentenceClickPayload) => {
    setDictState((prev) => ({ ...prev, rect: null }));
    setSentenceModal(payload);
  }, []);

  const handleToggleStarDictWord = async () => {
    const lemma = dictState.data?.lemma || dictState.data?.word;
    if (!lemma) return;
    const nextStar = !dictState.starred;
    setDictState((prev) => ({ ...prev, starred: nextStar }));
    await api.updateVocab(lemma, { starred: nextStar }).catch(() => {});
  };

  const handleSubmitScope = async (scope: string) => {
    if (!exam) return;
    // Cancel any pending debounced draft save so submit sends ONE clean single-flight sync
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyDraftRef.current = false;
    setSubmittingScope(scope);
    try {
      const res = await api.submitExam(year, {
        scope,
        answers: draft.answers,
        elapsedSeconds: secsRef.current,
      });
      setAttempts((prev) => [...prev, res.attempt]);
      setUnlockedScopes(res.unlockedScopes);
      setLatestAIReport(res.aiReport);
      setDraft((prev) => {
        const nextSubmitted = { ...(prev.submittedScopes || {}), [scope]: res.attempt.id };
        if (scope === 'all') {
          ['cloze', 'text-1', 'text-2', 'text-3', 'text-4', 'partB'].forEach((s) => {
            nextSubmitted[s] = res.attempt.id;
          });
        }
        return { ...prev, submittedScopes: nextSubmitted };
      });
      onDataChanged();
      onToast(
        `批改完成！${res.attempt.scopeLabel} 得分 ${res.attempt.scoreEarned}/${res.attempt.scorePossible}（正确率 ${res.attempt.accuracy}%），译文按钮已解锁，AI 日志已更新！`
      );
    } catch (err) {
      onToast(`提交失败：${err instanceof Error ? err.message : '未知错误'}`);
    } finally {
      setSubmittingScope(null);
    }
  };

  const handleUndoScopeSubmit = async (scope: string) => {
    const attemptId = draft.submittedScopes?.[scope] || draft.submittedScopes?.all;
    if (!attemptId) return;
    const target = attempts.find((a) => a.id === attemptId);
    const label = target ? `${target.scopeLabel}（第 ${target.round} 刷，${target.correctCount}/${target.totalQuestions}）` : scope;
    const ok = window.confirm(
      `确定撤销「${year}年 · ${label}」这次误交记录吗？\n\n撤销后将从交卷历史与 AI 预测模型中彻底删除本次记录，并清空本篇所选答案以便重新填写。`
    );
    if (!ok) return;
    try {
      const res = await api.deleteAttempt(attemptId);
      setAttempts(res.attempts.filter((a) => a.year === year).reverse());
      setUnlockedScopes(res.unlockedScopes);
      if (res.draft) setDraft(res.draft);
      setVisibleTranslations((prev) => ({ ...prev, [scope]: false }));
      setLatestAIReport(null);
      onDataChanged();
      onToast('已撤销该次误交记录并清除对 AI 预测的影响，请重新录入真实答案！');
    } catch {
      onToast('撤销失败，请稍后重试');
    }
  };

  const handleStartNewRound = async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyDraftRef.current = false;
    try {
      const res = await api.startNewRound(year);
      setDraft(res.draft);
      secsRef.current = 0;
      setTimerInitialSeconds(0);
      setTimerResetNonce((n) => n + 1);
      setVisibleTranslations({}); // Always default translations to hidden on new round!
      setLatestAIReport(null);
      onDataChanged();
      onToast(`已为 ${year} 年真题开启新一轮刷题（译文已默认隐藏，历史记录完整保留）`);
    } catch {
      onToast('开启新轮次失败');
    }
  };

  const toggleTranslation = (scope: string) => {
    setVisibleTranslations((prev) => ({ ...prev, [scope]: !prev[scope] }));
  };

  const scrollToEl = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleBlankClick = useCallback(
    (qn: number) => {
      setFocusedClozeQ(qn);
      scrollToEl(`q-${qn}`);
    },
    [scrollToEl]
  );

  if (loading || !exam) {
    return (
      <div className="app-container" style={{ textAlign: 'center', paddingTop: '80px', color: 'var(--ink-muted)' }}>
        正在拆封 {year} 年考研英语（二）真题卷...
      </div>
    );
  }

  const totalAnswered = Object.keys(draft.answers || {}).filter((k) => Number(k) >= 1 && Number(k) <= 45 && draft.answers[k]).length;
  const clozeAnswered = exam.cloze.questions.filter((q) => draft.answers[String(q.number)]).length;
  const partBAnswered = exam.readingPartB.items.filter((it) => draft.answers[String(it.number)]).length;
  const fullSubmitted = isScopeGraded('all');

  // Render translation lock/toggle bar adhering strictly to Requirement 4
  const renderTranslationControl = (scope: string, showGradeBtn = true) => {
    const unlocked = unlockedScopes.includes(scope);
    const visible = Boolean(visibleTranslations[scope]);
    const gradedThisRound = isScopeGraded(scope);

    return (
      <div className="translation-control-bar">
        {!unlocked ? (
          <span className="trans-locked-pill" title="首次做题自动隐藏译文以保持考场真实感，提交本篇或整卷后即可自主切换显示/隐藏">
            <Lock size={12} /> 首次作答隐藏译文（提交后解锁对照）
          </span>
        ) : (
          <button
            type="button"
            className={`trans-toggle-btn ${visible ? 'active' : ''}`}
            onClick={() => toggleTranslation(scope)}
          >
            {visible ? <EyeOff size={14} /> : <Eye size={14} />}
            {visible ? '隐藏译文' : '显示译文'}
          </button>
        )}

        {showGradeBtn && !gradedThisRound && (
          <button
            type="button"
            className="icon-btn"
            style={{ padding: '5px 11px', fontSize: '12px' }}
            disabled={submittingScope !== null}
            onClick={() => handleSubmitScope(scope)}
          >
            <CheckCircle2 size={13} color="var(--navy)" />
            {submittingScope === scope ? '批改中...' : '批改本篇'}
          </button>
        )}

        {showGradeBtn && gradedThisRound && Boolean(draft.submittedScopes?.[scope] || draft.submittedScopes?.all) && (
          <button
            type="button"
            className="icon-btn"
            style={{ padding: '5px 10px', fontSize: '12px', color: 'var(--seal-red)', borderColor: '#e6c2be' }}
            onClick={() => handleUndoScopeSubmit(scope)}
            title="撤销本次误交记录（同步从 AI 预测中清除，并解锁重填）"
          >
            <RotateCcw size={12} /> 撤销误交重填
          </button>
        )}
      </div>
    );
  };

  // Used choices in Part B for visual indicator
  const partBUsedLetters = new Set(
    exam.readingPartB.items.map((it) => draft.answers[String(it.number)]).filter(Boolean)
  );

  return (
    <div>
      {/* Sticky Exam Control Toolbar */}
      <header className="exam-sticky-bar">
        <div className="exam-bar-left">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <span style={{ fontFamily: 'var(--font-serif-cn)', fontWeight: 700, fontSize: '16px' }}>
            {year} 年真题
          </span>
          <span className="section-cn-tag">已选 {totalAnswered} / 45 题</span>
          <ExamTimer
            initialSeconds={timerInitialSeconds}
            resetNonce={timerResetNonce}
            paused={loading}
            secondsRef={secsRef}
          />
        </div>

        {/* Dual Interaction Mode Toggle */}
        <div className="mode-switch" role="group" aria-label="交互模式切换">
          <button
            type="button"
            className={`mode-switch-btn ${mode === 'word' ? 'active-word' : ''}`}
            onClick={() => setMode('word')}
            title="单击任意单词翻译考研词义并自动存入生词本"
          >
            <Sparkles size={13} /> 点词即译（生词本）
          </button>
          <button
            type="button"
            className={`mode-switch-btn ${mode === 'sentence' ? 'active-sentence' : ''}`}
            onClick={() => setMode('sentence')}
            title="单击任意句子收藏到长难句精析本（快捷键 S）"
          >
            <BookmarkPlus size={13} /> 选句收藏（长难句本）
          </button>
        </div>

        <div className="exam-bar-right">
          <a
            href={`/english/pdfs/${year}.pdf`}
            target="_blank"
            rel="noreferrer"
            className="icon-btn"
            title="打开原版 PDF 试卷"
          >
            <FileText size={14} /> 原卷 PDF
          </a>

          {fullSubmitted || Object.keys(draft.submittedScopes || {}).length > 0 ? (
            <>
              <button type="button" className="icon-btn" onClick={handleStartNewRound}>
                <RotateCcw size={14} /> 开启新一轮二刷
              </button>
              <button type="button" className="icon-btn emerald" onClick={onOpenAILog}>
                <BrainCircuit size={14} /> 查看 AI 诊断日志
              </button>
            </>
          ) : null}

          {!fullSubmitted && (
            <button
              type="button"
              className="icon-btn primary"
              disabled={submittingScope !== null}
              onClick={() => handleSubmitScope('all')}
            >
              <Send size={14} />
              {submittingScope === 'all' ? '批改并生成 AI 日志...' : '交卷并生成 AI 日志'}
            </button>
          )}
        </div>
      </header>

      <div className="exam-layout">
        {/* Sticky Left Navigation Outline */}
        <aside className="exam-toc">
          <h3 className="exam-toc-title">全卷导航 · {year}</h3>
          <div className="toc-list">
            <button type="button" className="toc-btn" onClick={() => scrollToEl('sec-cloze')}>
              <span>I. 完形填空</span>
              <span className={`toc-count ${clozeAnswered === 20 ? 'complete' : ''}`}>{clozeAnswered}/20</span>
            </button>
            {exam.readingPartA.texts.map((t) => {
              const cnt = t.questions.filter((q) => draft.answers[String(q.number)]).length;
              return (
                <button key={t.id} type="button" className="toc-btn" onClick={() => scrollToEl(`sec-${t.id}`)}>
                  <span>II-A. {t.label}</span>
                  <span className={`toc-count ${cnt === 5 ? 'complete' : ''}`}>{cnt}/5</span>
                </button>
              );
            })}
            <button type="button" className="toc-btn" onClick={() => scrollToEl('sec-partb')}>
              <span>II-B. 新题型</span>
              <span className={`toc-count ${partBAnswered === 5 ? 'complete' : ''}`}>{partBAnswered}/5</span>
            </button>
            <button type="button" className="toc-btn" onClick={() => scrollToEl('sec-trans')}>
              <span>III. 英译汉 (46)</span>
              <span className="toc-count">15分</span>
            </button>
            <button type="button" className="toc-btn" onClick={() => scrollToEl('sec-writing')}>
              <span>IV. 写作 (47-48)</span>
              <span className="toc-count">25分</span>
            </button>
          </div>

          <div
            style={{
              marginTop: '14px',
              paddingTop: '12px',
              borderTop: '1px dashed var(--paper-border-strong)',
              fontSize: '12px',
              color: 'var(--ink-muted)',
              lineHeight: 1.55,
            }}
          >
            <div>
              💡 <strong>操作贴士：</strong>
            </div>
            <div>• 单击英文单词即译考研词义，同时自动探测所在固定词组</div>
            <div>• 划选 2–7 个连续英文词可自由查询并收藏任意短语</div>
            <div>• 按 <kbd style={{ padding: '1px 4px', border: '1px solid #cbbba0', borderRadius: '3px' }}>S</kbd> 切换选句模式，点击句子收入长难句本</div>
            <div>• 右键选项可划线排除干扰项</div>
          </div>

          {attempts.length > 0 && (
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px dashed var(--paper-border-strong)' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '6px', color: 'var(--ink-secondary)' }}>
                本卷历史提交（{attempts.length}次）
              </div>
              {attempts.slice(-4).reverse().map((att) => (
                <div key={att.id} style={{ fontSize: '11.5px', color: 'var(--ink-muted)', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                  <span>{att.scope === 'all' ? `整卷 第${att.round}刷` : att.scope}</span>
                  <strong style={{ color: 'var(--navy)' }}>{att.scoreEarned}/{att.scorePossible}</strong>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Full Archival Exam Sheet */}
        <article className="paper-sheet" ref={paperSheetRef}>
          <div className="paper-masthead">
            <h1>{exam.title}</h1>
            <div className="paper-masthead-sub">
              <span>客观题 45 题（60分）+ 翻译（15分）+ 写作（25分）</span>
              <span>·</span>
              <span>
                当前模式：{mode === 'word' ? '点词查考研词义（自动入生词本）' : '选句收藏模式（点击任意句子收入长难句本）'}
              </span>
            </div>
          </div>

          {/* Instant AI Grading Summary Banner after submission */}
          {latestAIReport && (
            <div
              style={{
                background: 'linear-gradient(135deg, #1f3652 0%, #2a486b 100%)',
                color: '#fcf7eb',
                borderRadius: '12px',
                padding: '18px 22px',
                marginBottom: '28px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
              }}
            >
              <div style={{ flex: 1, minWidth: '260px' }}>
                <div style={{ fontSize: '12px', color: '#f3d893', fontWeight: 600, marginBottom: '4px' }}>
                  ✨ AI 诊断日志已自动生成 · {latestAIReport.trigger}
                </div>
                <div style={{ fontFamily: 'var(--font-serif-cn)', fontSize: '18px', fontWeight: 700 }}>
                  {latestAIReport.headline}
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'rgba(252,247,235,0.85)', lineHeight: 1.6 }}>
                  {latestAIReport.summary}
                </p>
              </div>
              <button type="button" className="icon-btn" style={{ background: '#f5dc9b', color: '#261a08', borderColor: '#f5dc9b', fontWeight: 700 }} onClick={onOpenAILog}>
                <BrainCircuit size={15} /> 打开完整 AI 实力报告
              </button>
            </div>
          )}

          {/* ==================== SECTION I: USE OF ENGLISH (CLOZE) ==================== */}
          <section id="sec-cloze" className="exam-section">
            <div className="section-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2>Section I Use of English</h2>
                <span className="section-cn-tag">完形填空 · 20题 × 0.5分 = 10分</span>
              </div>
              {renderTranslationControl('cloze', true)}
            </div>

            <div className="directions-box">
              <strong>Directions:</strong> {exam.cloze.directions}
            </div>

            <div className="passage-card">
              <div className="passage-header">
                <div>
                  <span className="passage-label">Cloze Passage</span>
                  {unlockedScopes.includes('cloze') && exam.cloze.topicTitle && (
                    <span className="passage-topic">《{exam.cloze.topicTitle}》</span>
                  )}
                </div>
                <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>点击文中蓝色题号可快速跳转至对应选项</span>
              </div>

              {exam.cloze.paragraphs.map((para, pIdx) => (
                <div className="para-block" key={pIdx}>
                  <div className="para-en-row">
                    <span className="para-num">P{pIdx + 1}</span>
                    <p className="para-en">
                      <InteractiveText
                        text={para}
                        mode={mode}
                        sectionId="cloze"
                        sectionLabel="完形填空"
                        paragraphIndex={pIdx}
                        paragraphTranslation={exam.cloze.translations?.[pIdx] || ''}
                        savedVocabSet={savedVocabSet}
                        savedSentenceSet={savedSentenceSet}
                        onWordClick={handleWordClick}
                        onSentenceClick={handleSentenceClick}
                        clozeAnswers={draft.answers}
                        clozeOptionMap={clozeOptionMap}
                        clozeGraded={clozeGradedMap}
                        onBlankClick={handleBlankClick}
                      />
                    </p>
                  </div>
                  {unlockedScopes.includes('cloze') && visibleTranslations.cloze && exam.cloze.translations?.[pIdx] && (
                    <div className="para-zh">{exam.cloze.translations[pIdx]}</div>
                  )}
                </div>
              ))}
            </div>

            {/* Cloze Questions 1-20 */}
            <div className="cloze-grid">
              {exam.cloze.questions.map((q) => {
                const chosen = draft.answers[String(q.number)] || '';
                const graded = isScopeGraded('cloze');
                const isRight = graded && chosen === q.answer;
                const elimSet = new Set(draft.eliminated?.[String(q.number)] || []);

                return (
                  <div
                    key={q.number}
                    id={`q-${q.number}`}
                    className={`question-card ${focusedClozeQ === q.number ? 'highlight-focus' : ''} ${
                      graded ? (isRight ? 'graded-correct' : 'graded-wrong') : ''
                    }`}
                  >
                    <div className="question-stem-row" style={{ marginBottom: '10px' }}>
                      <span className="question-num-badge">{q.number}</span>
                      {graded && (
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            color: isRight ? 'var(--emerald)' : 'var(--seal-red)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          {isRight ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                          {isRight ? '正确 (+0.5分)' : `错 · 正解 ${q.answer}`}
                        </span>
                      )}
                    </div>

                    <div className="options-list cloze-options-row">
                      {q.options.map((opt) => {
                        const isSelected = chosen === opt.label;
                        const isElim = elimSet.has(opt.label);
                        let cls = '';
                        if (graded) {
                          if (opt.label === q.answer) cls = 'correct-reveal';
                          else if (isSelected) cls = 'wrong-reveal';
                        } else if (isSelected) {
                          cls = 'selected';
                        }
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            className={`option-btn ${cls} ${!graded && isElim ? 'eliminated' : ''}`}
                            onClick={() => handleSelectAnswer(q.number, opt.label, 'cloze')}
                            onContextMenu={(e) => handleToggleEliminate(q.number, opt.label, e)}
                            title="左键选择；右键划线排除干扰项"
                          >
                            <span className="option-letter">{opt.label}</span>
                            <span style={{ flex: 1 }}>
                              <InteractiveText
                                text={opt.text}
                                mode="word"
                                sectionId="cloze"
                                sectionLabel={`完形第${q.number}题`}
                                paragraphIndex={0}
                                savedVocabSet={savedVocabSet}
                                savedSentenceSet={savedSentenceSet}
                                onWordClick={handleWordClick}
                                onSentenceClick={handleSentenceClick}
                                disableSentenceBookmark
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {graded && (
                      <div className="explanation-box">
                        <strong>详解：</strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* ==================== SECTION II PART A: READING TEXTS 1–4 ==================== */}
          <section id="sec-reading-a" className="exam-section">
            <div className="section-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2>Section II Reading Comprehension · Part A</h2>
                <span className="section-cn-tag">阅读理解四篇 · 20题 × 2分 = 40分</span>
              </div>
            </div>

            <div className="directions-box">
              <strong>Directions:</strong> {exam.readingPartA.directions}
            </div>

            {exam.readingPartA.texts.map((textObj) => {
              const scope = textObj.id; // text-1 .. text-4
              const unlocked = unlockedScopes.includes(scope);
              const showTrans = unlocked && Boolean(visibleTranslations[scope]);
              const graded = isScopeGraded(scope);

              return (
                <div key={textObj.id} id={`sec-${textObj.id}`} style={{ marginBottom: '42px', scrollMarginTop: '82px' }}>
                  <div className="passage-card">
                    <div className="passage-header">
                      <div>
                        <span className="passage-label">{textObj.label}</span>
                        {unlocked && <span className="passage-topic">主题：{textObj.topicTitle}</span>}
                      </div>
                      {renderTranslationControl(scope, true)}
                    </div>

                    {textObj.paragraphs.map((para, pIdx) => (
                      <div className="para-block" key={pIdx}>
                        <div className="para-en-row">
                          <span className="para-num">P{pIdx + 1}</span>
                          <p className="para-en">
                            <InteractiveText
                              text={para}
                              mode={mode}
                              sectionId={textObj.id}
                              sectionLabel={`阅读 ${textObj.label}`}
                              paragraphIndex={pIdx}
                              paragraphTranslation={textObj.translations?.[pIdx] || ''}
                              savedVocabSet={savedVocabSet}
                              savedSentenceSet={savedSentenceSet}
                              onWordClick={handleWordClick}
                              onSentenceClick={handleSentenceClick}
                            />
                          </p>
                        </div>
                        {showTrans && textObj.translations?.[pIdx] && (
                          <div className="para-zh">{textObj.translations[pIdx]}</div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 5 Reading Questions */}
                  {textObj.questions.map((q) => {
                    const chosen = draft.answers[String(q.number)] || '';
                    const isRight = graded && chosen === q.answer;
                    const elimSet = new Set(draft.eliminated?.[String(q.number)] || []);

                    return (
                      <div
                        key={q.number}
                        id={`q-${q.number}`}
                        className={`question-card ${graded ? (isRight ? 'graded-correct' : 'graded-wrong') : ''}`}
                      >
                        <div className="question-stem-row">
                          <div className="question-stem">
                            <span className="question-num-badge">{q.number}</span>
                            <InteractiveText
                              text={q.stem}
                              mode="word"
                              sectionId={textObj.id}
                              sectionLabel={`阅读 ${textObj.label} 第${q.number}题`}
                              paragraphIndex={0}
                              savedVocabSet={savedVocabSet}
                              savedSentenceSet={savedSentenceSet}
                              onWordClick={handleWordClick}
                              onSentenceClick={handleSentenceClick}
                              disableSentenceBookmark
                            />
                          </div>
                          {graded && (
                            <span
                              style={{
                                flexShrink: 0,
                                fontSize: '12.5px',
                                fontWeight: 700,
                                color: isRight ? 'var(--emerald)' : 'var(--seal-red)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                            >
                              {isRight ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                              {isRight ? '正确 (+2分)' : `错 · 正解 ${q.answer}`}
                            </span>
                          )}
                        </div>

                        <div className="options-list">
                          {q.options.map((opt) => {
                            const isSelected = chosen === opt.label;
                            const isElim = elimSet.has(opt.label);
                            let cls = '';
                            if (graded) {
                              if (opt.label === q.answer) cls = 'correct-reveal';
                              else if (isSelected) cls = 'wrong-reveal';
                            } else if (isSelected) {
                              cls = 'selected';
                            }
                            return (
                              <div key={opt.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  className={`option-btn ${cls} ${!graded && isElim ? 'eliminated' : ''}`}
                                  onClick={() => handleSelectAnswer(q.number, opt.label, scope)}
                                  onContextMenu={(e) => handleToggleEliminate(q.number, opt.label, e)}
                                >
                                  <span className="option-letter">{opt.label}</span>
                                  <span style={{ flex: 1 }}>
                                    <InteractiveText
                                      text={opt.text}
                                      mode="word"
                                      sectionId={textObj.id}
                                      sectionLabel={`阅读 ${textObj.label} 第${q.number}题`}
                                      paragraphIndex={0}
                                      savedVocabSet={savedVocabSet}
                                      savedSentenceSet={savedSentenceSet}
                                      onWordClick={handleWordClick}
                                      onSentenceClick={handleSentenceClick}
                                      disableSentenceBookmark
                                    />
                                  </span>
                                </button>
                                {!graded && (
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    style={{ padding: '6px', opacity: isElim ? 1 : 0.45 }}
                                    onClick={(e) => handleToggleEliminate(q.number, opt.label, e)}
                                    title={isElim ? '取消划线排除' : '划线排除干扰项'}
                                  >
                                    <Strikethrough size={13} />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {graded && (
                          <div className="explanation-box">
                            <strong>30年名师解析：</strong>
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>

          {/* ==================== SECTION II PART B: NEW TYPE (41–45) ==================== */}
          <section id="sec-partb" className="exam-section">
            <div className="section-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2>Section II Reading Comprehension · Part B</h2>
                <span className="section-cn-tag">
                  新题型 · {exam.readingPartB.type === 'subheading' ? '段落小标题' : '人物观点匹配'} · 5题 × 2分 = 10分
                </span>
              </div>
              {renderTranslationControl('partB', true)}
            </div>

            <div className="directions-box">
              <strong>Directions:</strong> {exam.readingPartB.directions}
            </div>

            {exam.readingPartB.type === 'matching' ? (
              <>
                <div className="passage-card">
                  <div className="passage-header">
                    <span className="passage-label">Part B Text</span>
                  </div>
                  {(exam.readingPartB.paragraphs || []).map((para, pIdx) => (
                    <div className="para-block" key={pIdx}>
                      <div className="para-en-row">
                        <span className="para-num">P{pIdx + 1}</span>
                        <p className="para-en">
                          <InteractiveText
                            text={para}
                            mode={mode}
                            sectionId="partB"
                            sectionLabel="新题型 Part B"
                            paragraphIndex={pIdx}
                            paragraphTranslation={exam.readingPartB.translations?.[pIdx] || ''}
                            savedVocabSet={savedVocabSet}
                            savedSentenceSet={savedSentenceSet}
                            onWordClick={handleWordClick}
                            onSentenceClick={handleSentenceClick}
                          />
                        </p>
                      </div>
                      {unlockedScopes.includes('partB') && visibleTranslations.partB && exam.readingPartB.translations?.[pIdx] && (
                        <div className="para-zh">{exam.readingPartB.translations[pIdx]}</div>
                      )}
                    </div>
                  ))}
                </div>

                {/* A-G Choices Reference Box */}
                <div className="partb-choices-panel">
                  <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '10px', color: 'var(--navy)' }}>
                    右栏备选观点（A — G，含两项多余干扰项）
                  </div>
                  {exam.readingPartB.choices.map((ch) => (
                    <div key={ch.label} className={`partb-choice-row ${partBUsedLetters.has(ch.label) ? 'used' : ''}`}>
                      <strong style={{ color: 'var(--navy)', minWidth: '22px' }}>{ch.label}.</strong>
                      <span>
                        <InteractiveText
                          text={ch.text}
                          mode="word"
                          sectionId="partB"
                          sectionLabel="新题型 Part B 选项"
                          paragraphIndex={0}
                          savedVocabSet={savedVocabSet}
                          savedSentenceSet={savedSentenceSet}
                          onWordClick={handleWordClick}
                          onSentenceClick={handleSentenceClick}
                          disableSentenceBookmark
                        />
                      </span>
                    </div>
                  ))}
                </div>

                {/* Matching Items 41-45 */}
                {exam.readingPartB.items.map((item) => {
                  const chosen = draft.answers[String(item.number)] || '';
                  const graded = isScopeGraded('partB');
                  const isRight = graded && chosen === item.answer;
                  const chosenText = exam.readingPartB.choices.find((c) => c.label === chosen)?.text;

                  return (
                    <div
                      key={item.number}
                      id={`q-${item.number}`}
                      className={`question-card ${graded ? (isRight ? 'graded-correct' : 'graded-wrong') : ''}`}
                    >
                      <div className="question-stem-row" style={{ alignItems: 'center' }}>
                        <div className="question-stem">
                          <span className="question-num-badge">{item.number}</span>
                          {item.prompt}
                        </div>
                        <div className="partb-selector-row">
                          {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((letOpt) => {
                            const isSel = chosen === letOpt;
                            let cls = '';
                            if (graded) {
                              if (letOpt === item.answer) cls = 'correct-reveal';
                              else if (isSel) cls = 'wrong-reveal';
                            } else if (isSel) {
                              cls = 'selected';
                            }
                            return (
                              <button
                                key={letOpt}
                                type="button"
                                className={`letter-chip ${cls}`}
                                onClick={() => handleSelectAnswer(item.number, letOpt, 'partB')}
                              >
                                {letOpt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {chosenText && (
                        <div style={{ fontSize: '13.5px', color: 'var(--navy)', fontFamily: 'var(--font-serif-en)' }}>
                          已匹配 <strong>{chosen}.</strong> {chosenText}
                        </div>
                      )}
                      {graded && (
                        <div className="explanation-box">
                          <strong>解析（正解 {item.answer}）：</strong>
                          {item.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            ) : (
              /* Subheading Format (2018, 2020, 2021, 2022, 2025) */
              <>
                <div className="partb-choices-panel">
                  <div style={{ fontWeight: 700, fontSize: '13.5px', marginBottom: '10px', color: 'var(--navy)' }}>
                    备选小标题列表（A — G，含两项多余小标题）
                  </div>
                  {exam.readingPartB.choices.map((ch) => (
                    <div key={ch.label} className={`partb-choice-row ${partBUsedLetters.has(ch.label) ? 'used' : ''}`}>
                      <strong style={{ color: 'var(--navy)', minWidth: '22px' }}>{ch.label}.</strong>
                      <span>{ch.text}</span>
                    </div>
                  ))}
                </div>

                {(exam.readingPartB.introParagraphs || []).length > 0 && (
                  <div className="passage-card">
                    {(exam.readingPartB.introParagraphs || []).map((para, pIdx) => (
                      <div className="para-block" key={pIdx}>
                        <p className="para-en">
                          <InteractiveText
                            text={para}
                            mode={mode}
                            sectionId="partB"
                            sectionLabel="新题型 Part B 引言"
                            paragraphIndex={pIdx}
                            paragraphTranslation={exam.readingPartB.introTranslations?.[pIdx] || ''}
                            savedVocabSet={savedVocabSet}
                            savedSentenceSet={savedSentenceSet}
                            onWordClick={handleWordClick}
                            onSentenceClick={handleSentenceClick}
                          />
                        </p>
                        {unlockedScopes.includes('partB') && visibleTranslations.partB && exam.readingPartB.introTranslations?.[pIdx] && (
                          <div className="para-zh" style={{ marginLeft: 0 }}>
                            {exam.readingPartB.introTranslations[pIdx]}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {exam.readingPartB.items.map((item) => {
                  const chosen = draft.answers[String(item.number)] || '';
                  const graded = isScopeGraded('partB');
                  const isRight = graded && chosen === item.answer;
                  const chosenText = exam.readingPartB.choices.find((c) => c.label === chosen)?.text;

                  return (
                    <div
                      key={item.number}
                      id={`q-${item.number}`}
                      className={`question-card ${graded ? (isRight ? 'graded-correct' : 'graded-wrong') : ''}`}
                    >
                      <div className="question-stem-row" style={{ alignItems: 'center', marginBottom: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="question-num-badge">{item.number}</span>
                          <span style={{ fontFamily: 'var(--font-serif-en)', fontWeight: 700, color: 'var(--navy)', fontSize: '16px' }}>
                            {chosen ? `${chosen}. ${chosenText}` : '请选择本段最恰当的小标题 __________________'}
                          </span>
                        </div>
                        <div className="partb-selector-row">
                          {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((letOpt) => {
                            const isSel = chosen === letOpt;
                            let cls = '';
                            if (graded) {
                              if (letOpt === item.answer) cls = 'correct-reveal';
                              else if (isSel) cls = 'wrong-reveal';
                            } else if (isSel) {
                              cls = 'selected';
                            }
                            return (
                              <button
                                key={letOpt}
                                type="button"
                                className={`letter-chip ${cls}`}
                                onClick={() => handleSelectAnswer(item.number, letOpt, 'partB')}
                              >
                                {letOpt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {(item.paragraphs || []).map((para, pIdx) => (
                        <div className="para-block" key={pIdx}>
                          <p className="para-en">
                            <InteractiveText
                              text={para}
                              mode={mode}
                              sectionId="partB"
                              sectionLabel={`新题型 Part B 第${item.number}段`}
                              paragraphIndex={pIdx}
                              paragraphTranslation={item.translations?.[pIdx] || ''}
                              savedVocabSet={savedVocabSet}
                              savedSentenceSet={savedSentenceSet}
                              onWordClick={handleWordClick}
                              onSentenceClick={handleSentenceClick}
                            />
                          </p>
                          {unlockedScopes.includes('partB') && visibleTranslations.partB && item.translations?.[pIdx] && (
                            <div className="para-zh" style={{ marginLeft: 0 }}>
                              {item.translations[pIdx]}
                            </div>
                          )}
                        </div>
                      ))}

                      {graded && (
                        <div className="explanation-box">
                          <strong>解析（正解 {item.answer}）：</strong>
                          {item.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {isScopeGraded('partB') && exam.readingPartB.extraNote && (
              <div className="explanation-box" style={{ marginBottom: '20px' }}>
                <strong>多余干扰项剖析：</strong>
                {exam.readingPartB.extraNote}
              </div>
            )}
          </section>

          {/* ==================== SECTION III: TRANSLATION (46) ==================== */}
          <section id="sec-trans" className="exam-section">
            <div className="section-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2>Section III Translation</h2>
                <span className="section-cn-tag">英译汉 · 第 46 题 · 15分</span>
              </div>
              <div className="translation-control-bar">
                {!(unlockedScopes.includes('translation') || (draft.subjective?.translation || '').trim().length >= 30) ? (
                  <span className="trans-locked-pill">
                    <Lock size={12} /> 写完个人译文（≥30字）或交卷后解锁参考译文
                  </span>
                ) : (
                  <button
                    type="button"
                    className={`trans-toggle-btn ${visibleTranslations.translation ? 'active' : ''}`}
                    onClick={() => toggleTranslation('translation')}
                  >
                    {visibleTranslations.translation ? <EyeOff size={14} /> : <Eye size={14} />}
                    {visibleTranslations.translation ? '隐藏参考译文' : '显示参考译文'}
                  </button>
                )}
              </div>
            </div>

            <div className="directions-box">
              <strong>46. Directions:</strong> {exam.translation.directions}
            </div>

            <div className="passage-card">
              {exam.translation.paragraphs.map((para, pIdx) => (
                <div className="para-block" key={pIdx}>
                  <p className="para-en">
                    <InteractiveText
                      text={para}
                      mode={mode}
                      sectionId="translation"
                      sectionLabel="Section III 翻译"
                      paragraphIndex={pIdx}
                      paragraphTranslation={exam.translation.referenceTranslation?.[pIdx] || ''}
                      savedVocabSet={savedVocabSet}
                      savedSentenceSet={savedSentenceSet}
                      onWordClick={handleWordClick}
                      onSentenceClick={handleSentenceClick}
                    />
                  </p>
                  {visibleTranslations.translation && exam.translation.referenceTranslation?.[pIdx] && (
                    <div className="para-zh" style={{ marginLeft: 0 }}>
                      <strong>高分参考译文：</strong>
                      {exam.translation.referenceTranslation[pIdx]}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, marginBottom: '8px', color: 'var(--ink-secondary)' }}>
              我的翻译作答（自动持久保存，当前 {draft.subjective?.translation?.length || 0} 字）：
            </label>
            <textarea
              className="subjective-textarea"
              style={{ fontFamily: 'var(--font-serif-cn)' }}
              placeholder="在此输入你的中文翻译，写满 30 字即可解锁对照高分参考译文..."
              value={draft.subjective?.translation || ''}
              onChange={(e) => handleSubjectiveChange('translation', e.target.value)}
            />
          </section>

          {/* ==================== SECTION IV: WRITING (47 & 48) ==================== */}
          <section id="sec-writing" className="exam-section">
            <div className="section-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2>Section IV Writing</h2>
                <span className="section-cn-tag">应用文 Part A (10分) + 图表作文 Part B (15分)</span>
              </div>
            </div>

            {/* Part A */}
            <div className="passage-card">
              <div className="passage-header">
                <span className="passage-label">Part A · 47. Directions (10 points)</span>
                <span style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>
                  当前词数：<strong>{countWords(draft.subjective?.writingA || '')}</strong> / 建议约 100 词
                </span>
              </div>
              <div style={{ fontFamily: 'var(--font-serif-en)', fontSize: '16px', lineHeight: 1.75, marginBottom: '14px' }}>
                {exam.writing.partA.directionsLines.map((line, i) => (
                  <div key={i}>
                    <InteractiveText
                      text={line}
                      mode="word"
                      sectionId="writingA"
                      sectionLabel="写作 Part A"
                      paragraphIndex={i}
                      savedVocabSet={savedVocabSet}
                      savedSentenceSet={savedSentenceSet}
                      onWordClick={handleWordClick}
                      onSentenceClick={handleSentenceClick}
                      disableSentenceBookmark
                    />
                  </div>
                ))}
              </div>
              <textarea
                className="subjective-textarea"
                placeholder="Write your Part A letter/email here (about 100 words, sign as Li Ming)..."
                value={draft.subjective?.writingA || ''}
                onChange={(e) => handleSubjectiveChange('writingA', e.target.value)}
              />
            </div>

            {/* Part B */}
            <div className="passage-card">
              <div className="passage-header">
                <span className="passage-label">Part B · 48. Directions (15 points)</span>
                <span style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>
                  当前词数：<strong>{countWords(draft.subjective?.writingB || '')}</strong> / 建议约 150 词
                </span>
              </div>
              <div style={{ fontFamily: 'var(--font-serif-en)', fontSize: '16px', lineHeight: 1.75, marginBottom: '12px' }}>
                {exam.writing.partB.directionsLines.map((line, i) => (
                  <div key={i}>
                    <InteractiveText
                      text={line}
                      mode="word"
                      sectionId="writingB"
                      sectionLabel="写作 Part B"
                      paragraphIndex={i}
                      savedVocabSet={savedVocabSet}
                      savedSentenceSet={savedSentenceSet}
                      onWordClick={handleWordClick}
                      onSentenceClick={handleSentenceClick}
                      disableSentenceBookmark
                    />
                  </div>
                ))}
              </div>

              <div className="chart-frame">
                <img
                  src={exam.writing.partB.chartImage}
                  alt={exam.writing.partB.chartTitle || `${year}年大作文图表`}
                  loading="lazy"
                  decoding="async"
                />
              </div>

              <textarea
                className="subjective-textarea"
                style={{ minHeight: '200px' }}
                placeholder="Write your Part B chart essay here (about 150 words: 1. describe & interpret chart, 2. give comments)..."
                value={draft.subjective?.writingB || ''}
                onChange={(e) => handleSubjectiveChange('writingB', e.target.value)}
              />
            </div>
          </section>

          {/* Bottom Action Footer */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              paddingTop: '20px',
              borderTop: '2px double var(--paper-border-strong)',
            }}
          >
            <div style={{ fontSize: '13.5px', color: 'var(--ink-secondary)' }}>
              已完成客观题 <strong>{totalAnswered} / 45</strong> 题 · 所有作答与草稿已自动持久化存储
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {fullSubmitted ? (
                <>
                  <button type="button" className="icon-btn" onClick={handleStartNewRound}>
                    <RotateCcw size={15} /> 开启新一轮二刷
                  </button>
                  <button type="button" className="icon-btn emerald" onClick={onOpenAILog}>
                    <BrainCircuit size={15} /> 查看 AI 能力诊断与分数预测
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="icon-btn primary"
                  disabled={submittingScope !== null}
                  onClick={() => handleSubmitScope('all')}
                >
                  <Send size={15} />
                  {submittingScope === 'all' ? '批改并生成 AI 诊断日志...' : '提交整卷并生成 AI 实力预测日志'}
                </button>
              )}
            </div>
          </div>
        </article>
      </div>

      {/* Plan B: Floating Free Multi-Word Selection Phrase Pill */}
      {selectionPill && !dictState.rect && (
        <button
          type="button"
          className="selection-phrase-pill"
          style={{
            top: Math.max(12, selectionPill.rect.top - 44),
            left: Math.max(12, Math.min(window.innerWidth - 240, selectionPill.rect.left + selectionPill.rect.width / 2 - 105)),
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleLookupSelectedPhrase}
        >
          <Link2 size={14} />
          <span>
            查短语：{selectionPill.text.length > 26 ? `${selectionPill.text.slice(0, 26)}…` : selectionPill.text}
          </span>
        </button>
      )}

      {/* Floating Kaoyan Dictionary & Phrase Popover */}
      <DictPopover
        data={dictState.data}
        loading={dictState.loading}
        anchorRect={dictState.rect}
        contextSentence={dictState.sentence}
        starred={dictState.starred}
        savedVocabSet={savedVocabSet}
        onClose={() => setDictState((prev) => ({ ...prev, rect: null }))}
        onToggleStar={handleToggleStarDictWord}
        onSaveMatchedPhrase={handleSaveMatchedPhrase}
        onSaveCurrentEntry={handleSaveCurrentPopoverEntry}
        onCollectSentence={() => {
          const { sentence, sectionId, sectionLabel, paragraphIndex, paragraphTranslation } = dictState;
          setDictState((prev) => ({ ...prev, rect: null }));
          setSentenceModal({
            sentence,
            sectionId: sectionId || 'dict',
            sectionLabel,
            paragraphIndex,
            paragraphTranslation,
          });
        }}
      />

      {/* Long Sentence Dissection & Collect Modal */}
      {sentenceModal && (
        <SentenceCollectModal
          sentence={sentenceModal.sentence}
          year={year}
          sectionId={sentenceModal.sectionId}
          sectionLabel={sentenceModal.sectionLabel}
          paragraphIndex={sentenceModal.paragraphIndex}
          paragraphTranslation={sentenceModal.paragraphTranslation}
          translationUnlocked={unlockedScopes.includes(sentenceModal.sectionId)}
          alreadyCollected={savedSentenceSet.has(sentenceModal.sentence)}
          onClose={() => setSentenceModal(null)}
          onSaved={(savedSent) => {
            setSavedSentenceSet((prev) => new Set(prev).add(savedSent));
            onDataChanged();
            onToast('已收藏到《长难句精析本》并完成句法结构剖析！');
          }}
        />
      )}
    </div>
  );
};
