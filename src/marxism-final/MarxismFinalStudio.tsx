import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  Filter,
  Grid,
  Highlighter,
  Lock,
  MousePointer2,
  PenTool,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import {
  HIGHLIGHTER_COLORS,
  HIGHLIGHTER_SIZES,
  isAnswerCorrect,
  normalizeSelection,
  PEN_COLORS,
  PEN_SIZES,
} from './helpers';
import { MockExamPanel } from './MockExamPanel';
import { NoteCanvasOverlay } from './NoteCanvasOverlay';
import { QuestionExplanation } from './QuestionExplanation';
import {
  listNotedQuestionIds,
  loadStrokes,
  loadStudyState,
  saveStrokes,
  saveStudyState,
} from './storage';
import type {
  AnswerVisibilityMode,
  MarxismStudyState,
  NoteStroke,
  NoteTool,
  QuizDataset,
  RawQuizQuestion,
} from './types';
import './marxism-final.css';

type WorkspaceMode = 'practice' | 'wrong' | 'mock';
type KindFilter = 'all' | 'single' | 'multi';
type StatusFilter = 'all' | 'todo' | 'noted';

const CATEGORIES = [
  '全部',
  '唯物论',
  '唯物辩证法',
  '认识论',
  '唯物史观',
  '政治经济学',
  '科学社会主义',
  '导论与时代化',
];

export function MarxismFinalStudio() {
  const [dataset, setDataset] = useState<QuizDataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [studyState, setStudyState] = useState<MarxismStudyState>(() => loadStudyState());
  const [mode, setMode] = useState<WorkspaceMode>('practice');

  // Navigation & filters
  const [currentQuestionId, setCurrentQuestionId] = useState<number>(() => studyState.lastQuestionId || 1);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('全部');
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPage, setDrawerPage] = useState(0);

  // Per-question transient UI state
  const [pendingMulti, setPendingMulti] = useState<string[]>([]);
  const [manualRevealMap, setManualRevealMap] = useState<Record<number, boolean>>({});
  const [confirmNewRound, setConfirmNewRound] = useState(false);

  // Note-taking & drawing state
  const [tool, setTool] = useState<NoteTool>('choice');
  const [penColor, setPenColor] = useState(PEN_COLORS[0].hex);
  const [hlColor, setHlColor] = useState(HIGHLIGHTER_COLORS[0].hex);
  const [penSize, setPenSize] = useState(PEN_SIZES[1].size);
  const [hlSize, setHlSize] = useState(HIGHLIGHTER_SIZES[1].size);
  const [strokes, setStrokes] = useState<NoteStroke[]>([]);
  const [notedIds, setNotedIds] = useState<Set<number>>(new Set());

  // Load 1387-question dataset
  useEffect(() => {
    let cancelled = false;
    fetch('/marxism-final/questions.json')
      .then((res) => {
        if (!res.ok) throw new Error(`题库加载失败 (HTTP ${res.status})`);
        return res.json() as Promise<QuizDataset>;
      })
      .then((data) => {
        if (!cancelled) setDataset(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : '题库加载失败，请刷新重试');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load IDs that already have saved hand-drawn note traces
  useEffect(() => {
    listNotedQuestionIds().then((ids) => setNotedIds(ids));
  }, []);

  // Persist study state whenever it changes
  useEffect(() => {
    saveStudyState(studyState);
  }, [studyState]);

  const wrongIds = useMemo(
    () =>
      Object.values(studyState.wrongMap)
        .sort((a, b) => b.wrongCount - a.wrongCount || b.lastAt - a.lastAt)
        .map((r) => r.questionId),
    [studyState.wrongMap]
  );

  // Filtered list of questions for practice / wrong modes
  const filteredQuestions = useMemo<RawQuizQuestion[]>(() => {
    if (!dataset) return [];
    let list = dataset.questions;
    if (mode === 'wrong') {
      const wrongSet = new Set(wrongIds);
      list = list.filter((q) => wrongSet.has(q.id));
    }
    if (kindFilter !== 'all') {
      list = list.filter((q) => q.type === kindFilter);
    }
    if (categoryFilter !== '全部') {
      list = list.filter((q) => dataset.topics[q.topicId]?.category === categoryFilter);
    }
    if (statusFilter === 'todo') {
      list = list.filter((q) => !studyState.roundAnswers[q.id]?.submitted);
    } else if (statusFilter === 'noted') {
      list = list.filter((q) => notedIds.has(q.id));
    }
    const kw = searchTerm.trim();
    if (kw) {
      const numJump = Number(kw.replace(/^#/, ''));
      if (Number.isInteger(numJump) && numJump > 0 && String(numJump) === kw.replace(/^#/, '')) {
        const exact = list.filter((q) => q.id === numJump);
        if (exact.length > 0) return exact;
      }
      const lower = kw.toLowerCase();
      list = list.filter(
        (q) =>
          q.stem.toLowerCase().includes(lower) ||
          q.options.some((o) => o.text.toLowerCase().includes(lower)) ||
          (dataset.topics[q.topicId]?.xiaoRef.toLowerCase().includes(lower) ?? false)
      );
    }
    return list;
  }, [dataset, mode, wrongIds, kindFilter, categoryFilter, statusFilter, searchTerm, studyState.roundAnswers, notedIds]);

  const currentIdx = useMemo(() => {
    if (filteredQuestions.length === 0) return -1;
    const found = filteredQuestions.findIndex((q) => q.id === currentQuestionId);
    return found >= 0 ? found : 0;
  }, [filteredQuestions, currentQuestionId]);

  const activeQuestion = currentIdx >= 0 ? filteredQuestions[currentIdx] : null;

  // Keep lastQuestionId synced when activeQuestion changes in practice mode
  useEffect(() => {
    if (mode === 'practice' && activeQuestion && activeQuestion.id !== studyState.lastQuestionId) {
      setStudyState((prev) => ({ ...prev, lastQuestionId: activeQuestion.id }));
    }
  }, [mode, activeQuestion?.id]);

  // Reset multi-select pending choices when switching questions
  useEffect(() => {
    if (!activeQuestion) {
      setPendingMulti([]);
      return;
    }
    const existing = studyState.roundAnswers[activeQuestion.id];
    setPendingMulti(existing?.selected ?? []);
  }, [activeQuestion?.id, studyState.round]);

  // Load saved strokes for active question from IndexedDB
  useEffect(() => {
    let cancelled = false;
    if (!activeQuestion) {
      setStrokes([]);
      return;
    }
    loadStrokes(activeQuestion.id).then((loaded) => {
      if (!cancelled) setStrokes(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [activeQuestion?.id]);

  const updateNotedPresence = useCallback((questionId: number, hasStrokes: boolean) => {
    setNotedIds((prev) => {
      const exists = prev.has(questionId);
      if (exists === hasStrokes) return prev;
      const next = new Set(prev);
      if (hasStrokes) next.add(questionId);
      else next.delete(questionId);
      return next;
    });
  }, []);

  const handleStrokesChange = useCallback(
    (next: NoteStroke[]) => {
      setStrokes(next);
      if (!activeQuestion) return;
      void saveStrokes(activeQuestion.id, next);
      updateNotedPresence(activeQuestion.id, next.length > 0);
    },
    [activeQuestion, updateNotedPresence]
  );

  // Submit answer and update round progress + Round 1 unlock + Wrong Book
  const commitAnswer = useCallback(
    (q: RawQuizQuestion, selectedRaw: string[]) => {
      const selected = normalizeSelection(selectedRaw);
      if (selected.length === 0) return;
      const correct = isAnswerCorrect(selected, q.answer);
      const now = Date.now();
      const total = dataset?.total ?? 1387;

      setStudyState((prev) => {
        const nextAnswers = {
          ...prev.roundAnswers,
          [q.id]: { selected, submitted: true, isCorrect: correct, answeredAt: now },
        };

        // Track Round 1 unique completed IDs for unlocking 40-question mock exam
        let nextSeen = prev.round1SeenIds;
        let nextRound1Completed = prev.round1Completed;
        if (!nextRound1Completed && !prev.round1SeenIds.includes(q.id)) {
          nextSeen = [...prev.round1SeenIds, q.id];
          if (nextSeen.length >= total) {
            nextRound1Completed = true;
          }
        }

        // Update Wrong Book
        const nextWrongMap = { ...prev.wrongMap };
        if (!correct) {
          const old = nextWrongMap[q.id];
          nextWrongMap[q.id] = {
            questionId: q.id,
            wrongCount: (old?.wrongCount ?? 0) + 1,
            lastWrong: selected,
            lastAt: now,
          };
        }

        return {
          ...prev,
          round1SeenIds: nextSeen,
          round1Completed: nextRound1Completed,
          roundAnswers: nextAnswers,
          wrongMap: nextWrongMap,
          lastQuestionId: mode === 'practice' ? q.id : prev.lastQuestionId,
        };
      });
    },
    [dataset?.total, mode]
  );

  const handleOptionClick = (q: RawQuizQuestion, optKey: string) => {
    const attempt = studyState.roundAnswers[q.id];
    if (attempt?.submitted) return;
    if (q.type === 'single') {
      setPendingMulti([optKey]);
      commitAnswer(q, [optKey]);
    } else {
      setPendingMulti((prev) =>
        prev.includes(optKey)
          ? prev.filter((k) => k !== optKey)
          : normalizeSelection([...prev, optKey])
      );
    }
  };

  const handleRedoCurrent = (qId: number) => {
    setStudyState((prev) => {
      const copy = { ...prev.roundAnswers };
      delete copy[qId];
      return { ...prev, roundAnswers: copy };
    });
    setPendingMulti([]);
    setManualRevealMap((prev) => ({ ...prev, [qId]: false }));
  };

  const handleRemoveFromWrong = (qId: number) => {
    setStudyState((prev) => {
      const copy = { ...prev.wrongMap };
      delete copy[qId];
      return { ...prev, wrongMap: copy };
    });
  };

  const handleStartNewRound = () => {
    const answeredEntries = Object.values(studyState.roundAnswers).filter((a) => a.submitted);
    const correctCnt = answeredEntries.filter((a) => a.isCorrect).length;
    setStudyState((prev) => ({
      ...prev,
      round: prev.round + 1,
      roundAnswers: {},
      historyRounds: [
        {
          round: prev.round,
          completedAt: Date.now(),
          total: dataset?.total ?? 1387,
          answered: answeredEntries.length,
          correct: correctCnt,
        },
        ...prev.historyRounds,
      ].slice(0, 20),
      lastQuestionId: 1,
    }));
    setCurrentQuestionId(1);
    setPendingMulti([]);
    setManualRevealMap({});
    setConfirmNewRound(false);
    setMode('practice');
  };

  const setAnswerVisibility = (v: AnswerVisibilityMode) => {
    setStudyState((prev) => ({ ...prev, answerVisibility: v }));
  };

  const handleRecordMockWrongs = useCallback(
    (wrongs: Array<{ questionId: number; selected: string[] }>) => {
      const now = Date.now();
      setStudyState((prev) => {
        const nextWrongMap = { ...prev.wrongMap };
        for (const w of wrongs) {
          const old = nextWrongMap[w.questionId];
          nextWrongMap[w.questionId] = {
            questionId: w.questionId,
            wrongCount: (old?.wrongCount ?? 0) + 1,
            lastWrong: w.selected,
            lastAt: now,
          };
        }
        return { ...prev, wrongMap: nextWrongMap };
      });
    },
    []
  );

  // Navigate prev / next
  const goPrev = useCallback(() => {
    if (currentIdx > 0) {
      setCurrentQuestionId(filteredQuestions[currentIdx - 1].id);
    }
  }, [currentIdx, filteredQuestions]);

  const goNext = useCallback(() => {
    if (currentIdx >= 0 && currentIdx < filteredQuestions.length - 1) {
      setCurrentQuestionId(filteredQuestions[currentIdx + 1].id);
    }
  }, [currentIdx, filteredQuestions]);

  // Keyboard shortcuts
  useEffect(() => {
    if (mode === 'mock') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key.toLowerCase() === 'v') {
        setTool('choice');
      } else if (e.key.toLowerCase() === 'p') {
        setTool('pen');
      } else if (e.key.toLowerCase() === 'h') {
        setTool('highlighter');
      } else if (e.key.toLowerCase() === 'e') {
        setTool('eraser');
      } else if (e.key === 'Enter' && activeQuestion?.type === 'multi') {
        const attempt = studyState.roundAnswers[activeQuestion.id];
        if (!attempt?.submitted && pendingMulti.length > 0) {
          e.preventDefault();
          commitAnswer(activeQuestion, pendingMulti);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, goPrev, goNext, activeQuestion, pendingMulti, studyState.roundAnswers, commitAnswer]);

  // Computed round stats
  const roundStats = useMemo(() => {
    const vals = Object.values(studyState.roundAnswers).filter((a) => a.submitted);
    const answered = vals.length;
    const correct = vals.filter((a) => a.isCorrect).length;
    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    return { answered, correct, accuracy };
  }, [studyState.roundAnswers]);

  if (loadError) {
    return (
      <div className="mf-root">
        <div className="mf-empty-card">
          <h2>题库加载遇到问题</h2>
          <p>{loadError}</p>
        </div>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="mf-root">
        <div className="mf-empty-card">
          <h2>正在装订马原期末 1387 题库…</h2>
          <p>加载肖秀荣背诵手册【上册】专题解析与手写笔记画板</p>
        </div>
      </div>
    );
  }

  const currentAttempt = activeQuestion ? studyState.roundAnswers[activeQuestion.id] : undefined;
  const isSubmitted = Boolean(currentAttempt?.submitted);
  const manualRevealed = activeQuestion ? Boolean(manualRevealMap[activeQuestion.id]) : false;
  const shouldShowAnswer =
    studyState.answerVisibility === 'show-all' || isSubmitted || manualRevealed;

  const activeColor = tool === 'highlighter' ? hlColor : penColor;
  const activeSize = tool === 'highlighter' ? hlSize : penSize;
  const currentTopic = activeQuestion ? dataset.topics[activeQuestion.topicId] : undefined;
  const currentHasNotes = activeQuestion ? notedIds.has(activeQuestion.id) || strokes.length > 0 : false;
  const totalPages = Math.ceil(filteredQuestions.length / 100);
  const drawerSlice = filteredQuestions.slice(drawerPage * 100, (drawerPage + 1) * 100);

  return (
    <div className="mf-root">
      {/* Minimalist Header */}
      <header className="mf-header">
        <div className="mf-header-title">
          <span className="mf-eyebrow">临时模块 · 肖秀荣背诵手册【上册】精解</span>
          <h1>马原期末刷题</h1>
        </div>

        <div className="mf-progress-pill" aria-label="刷题进度统计">
          <div className="mf-prog-item">
            <span className="mf-prog-label">第 {studyState.round} 轮</span>
            <strong className="mf-prog-value">
              {roundStats.answered} <i>/ {dataset.total}</i>
            </strong>
          </div>
          <span className="mf-prog-sep" aria-hidden="true" />
          <div className="mf-prog-item">
            <span className="mf-prog-label">正确率</span>
            <strong className="mf-prog-value is-good">{roundStats.accuracy}%</strong>
          </div>
          <span className="mf-prog-sep" aria-hidden="true" />
          <button
            type="button"
            className="mf-round-btn"
            onClick={() => setConfirmNewRound(true)}
            title="开启新一轮刷题（保留错题本、笔记痕迹与40题解锁状态）"
          >
            <RefreshCw size={13} />
            <span>新一轮</span>
          </button>
        </div>
      </header>

      {/* Mode Switcher + Global Answer Display Control */}
      <nav className="mf-mode-bar" aria-label="刷题模式与答案显示控制">
        <div className="mf-mode-tabs">
          <button
            type="button"
            className={`mf-mode-tab ${mode === 'practice' ? 'is-active' : ''}`}
            onClick={() => setMode('practice')}
          >
            顺序刷题 · {dataset.total}
          </button>
          <button
            type="button"
            className={`mf-mode-tab ${mode === 'wrong' ? 'is-active' : ''}`}
            onClick={() => {
              setMode('wrong');
              if (wrongIds.length > 0) setCurrentQuestionId(wrongIds[0]);
            }}
          >
            错题本 · {wrongIds.length}
          </button>
          <button
            type="button"
            className={`mf-mode-tab ${mode === 'mock' ? 'is-active' : ''} ${
              studyState.round1Completed ? 'is-unlocked' : 'is-locked'
            }`}
            onClick={() => setMode('mock')}
          >
            {studyState.round1Completed ? <Sparkles size={13} /> : <Lock size={13} />}
            <span>
              随机40题测验 ·{' '}
              {studyState.round1Completed
                ? '已解锁'
                : `${studyState.round1SeenIds.length}/${dataset.total}`}
            </span>
          </button>
        </div>

        {mode !== 'mock' && (
          <div className="mf-mode-right">
            <div className="mf-seg-control" role="group" aria-label="答案显示方式">
              <button
                type="button"
                className={studyState.answerVisibility === 'after-answer' ? 'is-active' : ''}
                onClick={() => setAnswerVisibility('after-answer')}
              >
                做完显示答案
              </button>
              <button
                type="button"
                className={studyState.answerVisibility === 'show-all' ? 'is-active' : ''}
                onClick={() => setAnswerVisibility('show-all')}
              >
                全部展示答案
              </button>
            </div>
            <button
              type="button"
              className={`mf-ghost-pill ${showFilterBar ? 'is-active' : ''}`}
              onClick={() => setShowFilterBar((v) => !v)}
              title="筛选题型与专题"
            >
              <Filter size={13} />
              <span>筛选</span>
            </button>
            <button
              type="button"
              className="mf-ghost-pill"
              onClick={() => {
                setDrawerPage(Math.max(0, Math.floor(Math.max(0, currentIdx) / 100)));
                setDrawerOpen(true);
              }}
            >
              <Grid size={13} />
              <span>题号目录</span>
            </button>
          </div>
        )}
      </nav>

      {/* Collapsible Minimal Filter Strip */}
      {mode !== 'mock' && showFilterBar && (
        <section className="mf-filter-bar" aria-label="题目筛选">
          <div className="mf-filter-search">
            <Search size={14} />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="搜关键词或输入题号（如 520）…"
            />
            {searchTerm && (
              <button type="button" onClick={() => setSearchTerm('')} aria-label="清除搜索">
                <X size={13} />
              </button>
            )}
          </div>

          <div className="mf-filter-group">
            {(['all', 'single', 'multi'] as KindFilter[]).map((k) => (
              <button
                key={k}
                type="button"
                className={kindFilter === k ? 'is-active' : ''}
                onClick={() => setKindFilter(k)}
              >
                {k === 'all' ? '全部题型' : k === 'single' ? '单选 (696)' : '多选 (691)'}
              </button>
            ))}
          </div>

          <div className="mf-filter-group">
            {(['all', 'todo', 'noted'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                className={statusFilter === st ? 'is-active' : ''}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all'
                  ? '全部状态'
                  : st === 'todo'
                    ? '仅看未做'
                    : `有笔记 (${notedIds.size})`}
              </button>
            ))}
          </div>

          <div className="mf-cat-strip">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={categoryFilter === cat ? 'is-active' : ''}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ==================== MOCK EXAM MODE ==================== */}
      {mode === 'mock' ? (
        <MockExamPanel
          dataset={dataset}
          round1Completed={studyState.round1Completed}
          round1Count={studyState.round1SeenIds.length}
          onGoBackPractice={() => setMode('practice')}
          onRecordWrongs={handleRecordMockWrongs}
          onStrokePresenceChange={updateNotedPresence}
        />
      ) : !activeQuestion ? (
        <section className="mf-empty-card">
          <h2>{mode === 'wrong' ? '错题本目前干干净净' : '没有符合当前筛选条件的题目'}</h2>
          <p>
            {mode === 'wrong'
              ? '刷题时做错的题目会自动收集到这里，方便集中二刷消灭薄弱点。'
              : '试试清空搜索词或切换回「全部题型 / 全部分类」。'}
          </p>
          <button
            type="button"
            className="mf-btn mf-btn-primary"
            onClick={() => {
              setMode('practice');
              setKindFilter('all');
              setStatusFilter('all');
              setCategoryFilter('全部');
              setSearchTerm('');
            }}
          >
            回到全部 1387 题
          </button>
        </section>
      ) : (
        /* ==================== MAIN QUESTION STUDY CARD ==================== */
        <article className="mf-study-card">
          {/* Card Top Bar: Question Meta + Integrated Note Toolbar */}
          <div className="mf-card-head">
            <div className="mf-card-meta">
              <span className="mf-q-num">#{String(activeQuestion.id).padStart(4, '0')}</span>
              <span className={`mf-chip ${activeQuestion.type === 'multi' ? 'is-multi' : 'is-accent'}`}>
                {activeQuestion.type === 'multi' ? '多选题' : '单选题'}
              </span>
              {currentTopic && (
                <span className="mf-chip">
                  {currentTopic.category}
                  {currentTopic.isPhilosophy ? ' · 哲学' : ''}
                </span>
              )}
              {currentHasNotes && <span className="mf-chip is-noted">已保留笔记</span>}
              {studyState.wrongMap[activeQuestion.id] && (
                <span className="mf-chip is-wrong-tag">
                  错 {studyState.wrongMap[activeQuestion.id].wrongCount} 次
                </span>
              )}
            </div>

            {/* Integrated Minimalist Note & Drawing Toolbar */}
            <div className="mf-note-toolbar" role="toolbar" aria-label="做题与手写笔记工具栏">
              <button
                type="button"
                className={`mf-tool-btn ${tool === 'choice' ? 'is-active' : ''}`}
                onClick={() => setTool('choice')}
                title="选择互动模式 (V)"
              >
                <MousePointer2 size={14} />
                <span>选择</span>
              </button>
              <button
                type="button"
                className={`mf-tool-btn ${tool === 'pen' ? 'is-active' : ''}`}
                onClick={() => setTool('pen')}
                title="钢笔做题/批注 (P)"
              >
                <PenTool size={14} />
                <span>钢笔</span>
              </button>
              <button
                type="button"
                className={`mf-tool-btn ${tool === 'highlighter' ? 'is-active' : ''}`}
                onClick={() => setTool('highlighter')}
                title="荧光笔划重点 (H)"
              >
                <Highlighter size={14} />
                <span>荧光笔</span>
              </button>
              <button
                type="button"
                className={`mf-tool-btn ${tool === 'eraser' ? 'is-active' : ''}`}
                onClick={() => setTool('eraser')}
                title="橡皮擦擦除笔迹 (E)"
              >
                <Eraser size={14} />
                <span>橡皮</span>
              </button>

              {(tool === 'pen' || tool === 'highlighter') && (
                <div className="mf-color-dots">
                  {(tool === 'pen' ? PEN_COLORS : HIGHLIGHTER_COLORS).map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      className={`mf-color-dot ${activeColor === c.hex ? 'is-active' : ''}`}
                      style={{ background: c.hex }}
                      title={c.label}
                      aria-label={`颜色 ${c.label}`}
                      onClick={() => (tool === 'pen' ? setPenColor(c.hex) : setHlColor(c.hex))}
                    />
                  ))}
                  {(tool === 'pen' ? PEN_SIZES : HIGHLIGHTER_SIZES).map((sz) => (
                    <button
                      key={sz.label}
                      type="button"
                      className={`mf-size-chip ${activeSize === sz.size ? 'is-active' : ''}`}
                      onClick={() => (tool === 'pen' ? setPenSize(sz.size) : setHlSize(sz.size))}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="mf-tool-icon-btn"
                disabled={strokes.length === 0}
                onClick={() => handleStrokesChange(strokes.slice(0, -1))}
                title="撤销上一笔"
                aria-label="撤销上一笔"
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                className="mf-tool-icon-btn"
                disabled={strokes.length === 0}
                onClick={() => handleStrokesChange([])}
                title="清空本题笔迹"
                aria-label="清空本题笔迹"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          {/* Subtle Mode Hint when Drawing */}
          {tool !== 'choice' && (
            <div className="mf-note-banner">
              <span>
                当前处于
                <strong>
                  {tool === 'pen' ? '钢笔笔记' : tool === 'highlighter' ? '荧光笔高亮' : '橡皮擦'}
                </strong>
                模式：可直接在题干和选项上勾画（痕迹自动保存），下方可快捷选答或直接点击「显示答案」核对。
              </span>
              <button type="button" onClick={() => setTool('choice')}>
                切回选择模式
              </button>
            </div>
          )}

          {/* Annotatable Question Surface: Stem + Options + Vector Canvas Overlay */}
          <div className="mf-annotatable-surface">
            <h2 className="mf-stem">
              {activeQuestion.id}. {activeQuestion.stem}
            </h2>

            <div className="mf-options-list" role="group" aria-label="题目选项">
              {activeQuestion.options.map((opt) => {
                const chosenList = isSubmitted ? currentAttempt?.selected ?? [] : pendingMulti;
                const isSelected = chosenList.includes(opt.key);
                const isTrueAns = activeQuestion.answer.includes(opt.key);

                let stateCls = '';
                if (shouldShowAnswer) {
                  if (isTrueAns) stateCls = 'is-correct';
                  else if (isSelected) stateCls = 'is-wrong';
                } else if (isSelected) {
                  stateCls = 'is-selected';
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`mf-option-row ${stateCls}`}
                    onClick={() => handleOptionClick(activeQuestion, opt.key)}
                    disabled={isSubmitted}
                  >
                    <span className="mf-option-key">{opt.key}</span>
                    <span className="mf-option-text">{opt.text}</span>
                    {shouldShowAnswer && isTrueAns && (
                      <CheckCircle2 size={16} className="mf-opt-icon ok" aria-label="正确选项" />
                    )}
                    {shouldShowAnswer && isSelected && !isTrueAns && (
                      <XCircle size={16} className="mf-opt-icon bad" aria-label="错选" />
                    )}
                  </button>
                );
              })}
            </div>

            <NoteCanvasOverlay
              tool={tool}
              color={activeColor}
              strokeWidth={activeSize}
              strokes={strokes}
              onChangeStrokes={handleStrokesChange}
            />
          </div>

          {/* Multi-choice confirm OR Note-mode quick option pick bar */}
          {!isSubmitted && (activeQuestion.type === 'multi' || tool !== 'choice') && (
            <div className="mf-quick-pick-bar">
              {tool !== 'choice' && (
                <>
                  <span>快捷选答：</span>
                  {activeQuestion.options.map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      className={`mf-quick-key ${pendingMulti.includes(o.key) ? 'is-selected' : ''}`}
                      onClick={() => handleOptionClick(activeQuestion, o.key)}
                    >
                      {o.key}
                    </button>
                  ))}
                </>
              )}
              {activeQuestion.type === 'multi' && (
                <button
                  type="button"
                  className="mf-btn mf-btn-primary mf-submit-multi"
                  disabled={pendingMulti.length === 0}
                  onClick={() => commitAnswer(activeQuestion, pendingMulti)}
                >
                  <Check size={14} />
                  确认提交多选（已选 {pendingMulti.length ? pendingMulti.join('、') : '0'}）
                </button>
              )}
            </div>
          )}

          {/* Action Row */}
          <div className="mf-card-actions">
            <div className="mf-card-actions-left">
              {studyState.answerVisibility !== 'show-all' && !isSubmitted && (
                <button
                  type="button"
                  className={`mf-btn ${manualRevealed ? 'mf-btn-soft is-active' : 'mf-btn-soft'}`}
                  onClick={() =>
                    setManualRevealMap((prev) => ({
                      ...prev,
                      [activeQuestion.id]: !prev[activeQuestion.id],
                    }))
                  }
                >
                  {manualRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{manualRevealed ? '隐藏答案' : '显示答案'}</span>
                </button>
              )}

              {isSubmitted && (
                <button
                  type="button"
                  className="mf-btn mf-btn-ghost"
                  onClick={() => handleRedoCurrent(activeQuestion.id)}
                >
                  <RotateCcw size={13} />
                  <span>重做本题</span>
                </button>
              )}

              {mode === 'wrong' && studyState.wrongMap[activeQuestion.id] && (
                <button
                  type="button"
                  className="mf-btn mf-btn-ghost"
                  onClick={() => handleRemoveFromWrong(activeQuestion.id)}
                >
                  <Check size={13} />
                  <span>移出错题本</span>
                </button>
              )}
            </div>

            <div className="mf-card-actions-right">
              <span className="mf-counter-label">
                {currentIdx + 1} / {filteredQuestions.length}
              </span>
              <button
                type="button"
                className="mf-btn mf-btn-ghost"
                disabled={currentIdx <= 0}
                onClick={goPrev}
              >
                <ChevronLeft size={15} />
                <span>上一题</span>
              </button>
              <button
                type="button"
                className="mf-btn mf-btn-primary"
                disabled={currentIdx >= filteredQuestions.length - 1}
                onClick={goNext}
              >
                <span>下一题</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* Answer & Xiao Handbook Explanation + Everyday Analogy */}
          {shouldShowAnswer && (
            <QuestionExplanation
              question={activeQuestion}
              topic={currentTopic}
              userSelected={currentAttempt?.selected}
              submitted={isSubmitted}
              isCorrect={currentAttempt?.isCorrect}
              noteSelfCheck={!isSubmitted}
            />
          )}
        </article>
      )}

      {/* Subtle Footer Hint */}
      <footer className="mf-footer-note">
        <span>快捷键：← / → 切题 · V 选择 · P 钢笔 · H 荧光笔 · E 橡皮</span>
        <span>
          {studyState.round1Completed
            ? '第一轮已通关 · 随机40题测验已永久解锁'
            : `第一轮通关进度 ${studyState.round1SeenIds.length} / ${dataset.total}（完成后解锁随机40题测验）`}
        </span>
      </footer>

      {/* ==================== QUESTION NAVIGATOR DRAWER ==================== */}
      {drawerOpen && (
        <div
          className="mf-drawer-backdrop"
          role="presentation"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="mf-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="题号目录"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mf-drawer-head">
              <div>
                <h3>题号目录</h3>
                <p>当前列表共 {filteredQuestions.length} 题 · 点击快速跳转</p>
              </div>
              <button
                type="button"
                className="mf-drawer-close"
                onClick={() => setDrawerOpen(false)}
                aria-label="关闭题号目录"
              >
                <X size={18} />
              </button>
            </div>

            {totalPages > 1 && (
              <div className="mf-drawer-pages">
                {Array.from({ length: totalPages }, (_, i) => {
                  const start = i * 100 + 1;
                  const end = Math.min(filteredQuestions.length, (i + 1) * 100);
                  return (
                    <button
                      key={i}
                      type="button"
                      className={drawerPage === i ? 'is-active' : ''}
                      onClick={() => setDrawerPage(i)}
                    >
                      {start}-{end}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mf-drawer-legend">
              <span><i className="dot ok" />答对</span>
              <span><i className="dot bad" />答错</span>
              <span><i className="dot noted" />有笔记</span>
            </div>

            <div className="mf-drawer-grid">
              {drawerSlice.map((q) => {
                const att = studyState.roundAnswers[q.id];
                const hasNote = notedIds.has(q.id);
                const isCur = activeQuestion?.id === q.id;
                const statusCls = att?.submitted
                  ? att.isCorrect
                    ? 'is-correct'
                    : 'is-wrong'
                  : '';
                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`mf-drawer-cell ${statusCls} ${isCur ? 'is-current' : ''}`}
                    onClick={() => {
                      setCurrentQuestionId(q.id);
                      setDrawerOpen(false);
                    }}
                  >
                    <span>{q.id}</span>
                    {hasNote && <i className="mf-note-dot" aria-label="有手写笔记" />}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* ==================== START NEW ROUND MODAL ==================== */}
      {confirmNewRound && (
        <div
          className="mf-drawer-backdrop is-center"
          role="presentation"
          onClick={() => setConfirmNewRound(false)}
        >
          <div
            className="mf-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="开启新一轮刷题"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>开启第 {studyState.round + 1} 轮刷题？</h3>
            <p>
              当前第 {studyState.round} 轮已作答 {roundStats.answered} 题（正确率 {roundStats.accuracy}%）。
              开启新一轮将清空本轮作答状态从第 1 题重新刷，但会<strong>完整保留你的错题本、手写/荧光笔笔记痕迹以及第一轮40题解锁进度</strong>。
            </p>
            <div className="mf-modal-actions">
              <button
                type="button"
                className="mf-btn mf-btn-ghost"
                onClick={() => setConfirmNewRound(false)}
              >
                先不重置
              </button>
              <button
                type="button"
                className="mf-btn mf-btn-primary"
                onClick={handleStartNewRound}
              >
                确认开启第 {studyState.round + 1} 轮
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
