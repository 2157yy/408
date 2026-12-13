import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Eraser,
  Eye,
  EyeOff,
  Highlighter,
  Lock,
  MousePointer2,
  PenTool,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  XCircle,
} from 'lucide-react';
import {
  formatDuration,
  generateRandom40Ids,
  HIGHLIGHTER_COLORS,
  HIGHLIGHTER_SIZES,
  isAnswerCorrect,
  normalizeSelection,
  PEN_COLORS,
  PEN_SIZES,
} from './helpers';
import { NoteCanvasOverlay } from './NoteCanvasOverlay';
import { QuestionExplanation } from './QuestionExplanation';
import {
  loadActiveMock,
  loadMockHistory,
  loadStrokes,
  saveActiveMock,
  saveMockHistory,
  saveStrokes,
} from './storage';
import type {
  MockExamHistory,
  MockExamSession,
  NoteStroke,
  NoteTool,
  QuizDataset,
  RawQuizQuestion,
} from './types';

interface MockExamPanelProps {
  dataset: QuizDataset;
  round1Completed: boolean;
  round1Count: number;
  onGoBackPractice: () => void;
  onRecordWrongs: (wrongs: Array<{ questionId: number; selected: string[] }>) => void;
  onStrokePresenceChange: (questionId: number, hasStrokes: boolean) => void;
}

export function MockExamPanel({
  dataset,
  round1Completed,
  round1Count,
  onGoBackPractice,
  onRecordWrongs,
  onStrokePresenceChange,
}: MockExamPanelProps) {
  const [session, setSession] = useState<MockExamSession | null>(() => loadActiveMock());
  const [history, setHistory] = useState<MockExamHistory[]>(() => loadMockHistory());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [onlyWrongReview, setOnlyWrongReview] = useState(false);

  // Integrated note tools inside Mock Exam too!
  const [tool, setTool] = useState<NoteTool>('choice');
  const [penColor, setPenColor] = useState(PEN_COLORS[0].hex);
  const [hlColor, setHlColor] = useState(HIGHLIGHTER_COLORS[0].hex);
  const [penSize, setPenSize] = useState(PEN_SIZES[1].size);
  const [hlSize, setHlSize] = useState(HIGHLIGHTER_SIZES[1].size);
  const [strokes, setStrokes] = useState<NoteStroke[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});

  const questionMap = useMemo(() => {
    const map = new Map<number, RawQuizQuestion>();
    for (const q of dataset.questions) map.set(q.id, q);
    return map;
  }, [dataset]);

  const examQuestions = useMemo(() => {
    if (!session) return [];
    return session.questionIds
      .map((id) => questionMap.get(id))
      .filter((q): q is RawQuizQuestion => Boolean(q));
  }, [session, questionMap]);

  const visibleIndices = useMemo(() => {
    if (!session) return [];
    if (!session.submitted || !onlyWrongReview) {
      return examQuestions.map((_, i) => i);
    }
    return examQuestions
      .map((q, i) => ({ q, i }))
      .filter(({ q }) => !isAnswerCorrect(session.answers[q.id] ?? [], q.answer))
      .map(({ i }) => i);
  }, [session, examQuestions, onlyWrongReview]);

  const activeQuestion = examQuestions[currentIdx] ?? null;

  // Live timer while exam is active and not submitted
  useEffect(() => {
    if (!session || session.submitted) return;
    const timer = window.setInterval(() => {
      setSession((prev) => {
        if (!prev || prev.submitted) return prev;
        const next = { ...prev, durationSec: prev.durationSec + 1 };
        saveActiveMock(next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session?.id, session?.submitted]);

  // Load saved strokes for active question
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

  const handleStrokesChange = useCallback(
    (next: NoteStroke[]) => {
      setStrokes(next);
      if (!activeQuestion) return;
      void saveStrokes(activeQuestion.id, next);
      onStrokePresenceChange(activeQuestion.id, next.length > 0);
    },
    [activeQuestion, onStrokePresenceChange]
  );

  const startNewMock = () => {
    const ids = generateRandom40Ids(dataset);
    const next: MockExamSession = {
      id: `mock-${Date.now()}`,
      createdAt: Date.now(),
      questionIds: ids,
      answers: {},
      submitted: false,
      durationSec: 0,
    };
    setSession(next);
    saveActiveMock(next);
    setCurrentIdx(0);
    setOnlyWrongReview(false);
    setRevealedIds({});
  };

  const toggleOption = (q: RawQuizQuestion, optKey: string) => {
    if (!session || session.submitted) return;
    setSession((prev) => {
      if (!prev || prev.submitted) return prev;
      const cur = prev.answers[q.id] ?? [];
      let nextSel: string[];
      if (q.type === 'single') {
        nextSel = [optKey];
      } else {
        nextSel = cur.includes(optKey)
          ? cur.filter((k) => k !== optKey)
          : normalizeSelection([...cur, optKey]);
      }
      const next: MockExamSession = {
        ...prev,
        answers: { ...prev.answers, [q.id]: nextSel },
      };
      saveActiveMock(next);
      return next;
    });
  };

  const submitExam = () => {
    if (!session || session.submitted) return;
    let score = 0;
    const wrongs: Array<{ questionId: number; selected: string[] }> = [];
    for (const q of examQuestions) {
      const sel = session.answers[q.id] ?? [];
      if (isAnswerCorrect(sel, q.answer)) {
        score += 1;
      } else {
        wrongs.push({ questionId: q.id, selected: sel });
      }
    }
    const finished: MockExamSession = {
      ...session,
      submitted: true,
      submittedAt: Date.now(),
      score,
    };
    setSession(finished);
    saveActiveMock(finished);
    if (wrongs.length > 0) onRecordWrongs(wrongs);

    const record: MockExamHistory = {
      id: finished.id,
      createdAt: finished.submittedAt!,
      total: examQuestions.length,
      score,
      durationSec: finished.durationSec,
    };
    const nextHistory = [record, ...history].slice(0, 30);
    setHistory(nextHistory);
    saveMockHistory(nextHistory);
  };

  // ==================== LOCKED STATE ====================
  if (!round1Completed) {
    const pct = Math.min(100, Math.round((round1Count / Math.max(1, dataset.total)) * 100));
    const remaining = Math.max(0, dataset.total - round1Count);
    return (
      <section className="mf-lock-card" aria-label="随机40题测验锁定说明">
        <div className="mf-lock-icon">
          <Lock size={26} />
        </div>
        <h2>随机 40 题模拟测验 · 待解锁</h2>
        <p className="mf-lock-desc">
          完成第一轮全部 {dataset.total} 道题目的刷题后，自动解锁随机 40 题模拟测验（20 单选 + 20 多选，计时评分并自动汇总错题）。
        </p>
        <div className="mf-lock-progress-box">
          <div className="mf-lock-progress-row">
            <span>第一轮解锁进度</span>
            <strong>
              {round1Count} / {dataset.total} 题（{pct}%）
            </strong>
          </div>
          <div className="mf-progress-track">
            <span style={{ width: `${pct}%` }} />
          </div>
          <small>还差 {remaining} 题即可解锁随机 40 题测验</small>
        </div>
        <button type="button" className="mf-btn mf-btn-primary" onClick={onGoBackPractice}>
          返回继续第一轮刷题
        </button>
      </section>
    );
  }

  // ==================== UNLOCKED LANDING ====================
  if (!session || !activeQuestion) {
    return (
      <section className="mf-lock-card mf-mock-ready">
        <div className="mf-lock-icon is-unlocked">
          <Sparkles size={26} />
        </div>
        <h2>随机 40 题期末模拟测验 · 已解锁</h2>
        <p className="mf-lock-desc">
          已通过第一轮全题库通关校验！每次开考将从 {dataset.total} 题中随机抽取 20 道单选题 + 20 道多选题，支持画笔笔记与交卷即时解析。
        </p>
        <button type="button" className="mf-btn mf-btn-primary" onClick={startNewMock}>
          立即随机组卷（40 题）
        </button>
        {history.length > 0 && (
          <div className="mf-mock-history">
            <h3>历史测验成绩</h3>
            <ul>
              {history.slice(0, 6).map((h) => (
                <li key={h.id}>
                  <span>{new Date(h.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  <strong>
                    {h.score} / {h.total} 题（{Math.round((h.score / h.total) * 100)}%）
                  </strong>
                  <small>用时 {formatDuration(h.durationSec)}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    );
  }

  const answeredCount = examQuestions.filter((q) => (session.answers[q.id]?.length ?? 0) > 0).length;
  const userSel = session.answers[activeQuestion.id] ?? [];
  const qCorrect = session.submitted ? isAnswerCorrect(userSel, activeQuestion.answer) : false;
  const showExp = session.submitted || Boolean(revealedIds[activeQuestion.id]);
  const activeColor = tool === 'highlighter' ? hlColor : penColor;
  const activeSize = tool === 'highlighter' ? hlSize : penSize;
  const currentPosInVisible = visibleIndices.indexOf(currentIdx);

  return (
    <div className="mf-mock-workspace">
      {/* Top Mock Status Banner */}
      <div className="mf-mock-bar">
        <div className="mf-mock-bar-left">
          <span className="mf-chip is-accent">随机 40 题测验</span>
          <span className="mf-mock-stat">
            <Clock size={14} /> {formatDuration(session.durationSec)}
          </span>
          <span className="mf-mock-stat">
            已答 <b>{answeredCount}</b> / {examQuestions.length}
          </span>
          {session.submitted && (
            <span className="mf-mock-score">
              得分：{session.score} / {examQuestions.length}（{Math.round(((session.score ?? 0) / examQuestions.length) * 100)}%）
            </span>
          )}
        </div>
        <div className="mf-mock-bar-actions">
          {session.submitted ? (
            <>
              <button
                type="button"
                className={`mf-btn mf-btn-soft ${onlyWrongReview ? 'is-active' : ''}`}
                onClick={() => {
                  const next = !onlyWrongReview;
                  setOnlyWrongReview(next);
                  if (next) {
                    const firstWrong = examQuestions.findIndex(
                      (q) => !isAnswerCorrect(session.answers[q.id] ?? [], q.answer)
                    );
                    if (firstWrong >= 0) setCurrentIdx(firstWrong);
                  }
                }}
              >
                {onlyWrongReview ? '查看全部 40 题' : `仅看错题 (${examQuestions.length - (session.score ?? 0)})`}
              </button>
              <button type="button" className="mf-btn mf-btn-primary" onClick={startNewMock}>
                <RotateCcw size={14} /> 再抽 40 题
              </button>
            </>
          ) : (
            <button type="button" className="mf-btn mf-btn-primary" onClick={submitExam}>
              <Check size={14} /> 交卷评分
            </button>
          )}
        </div>
      </div>

      {/* Compact 1-40 Answer Sheet Strip */}
      <div className="mf-mock-grid" aria-label="40题答题卡">
        {examQuestions.map((q, idx) => {
          const sel = session.answers[q.id] ?? [];
          const isCur = idx === currentIdx;
          let stateCls = '';
          if (session.submitted) {
            stateCls = isAnswerCorrect(sel, q.answer) ? 'is-correct' : 'is-wrong';
          } else if (sel.length > 0) {
            stateCls = 'is-answered';
          }
          return (
            <button
              key={q.id}
              type="button"
              className={`mf-mock-cell ${stateCls} ${isCur ? 'is-current' : ''}`}
              onClick={() => setCurrentIdx(idx)}
              title={`第 ${idx + 1} 题（题库 #${q.id}）`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Question Card with Note Canvas */}
      <article className="mf-study-card">
        <div className="mf-card-head">
          <div className="mf-card-meta">
            <span className="mf-q-num">
              第 {currentIdx + 1} / {examQuestions.length} 题
            </span>
            <span className="mf-q-origin">题库 #{activeQuestion.id}</span>
            <span className={`mf-chip ${activeQuestion.type === 'multi' ? 'is-multi' : 'is-accent'}`}>
              {activeQuestion.type === 'multi' ? '多选题' : '单选题'}
            </span>
            <span className="mf-chip">
              {dataset.topics[activeQuestion.topicId]?.category ?? '马原'}
            </span>
          </div>

          <div className="mf-note-toolbar" role="toolbar" aria-label="做题笔记工具">
            <button
              type="button"
              className={`mf-tool-btn ${tool === 'choice' ? 'is-active' : ''}`}
              onClick={() => setTool('choice')}
              title="选择选项模式"
            >
              <MousePointer2 size={14} />
              <span>选择</span>
            </button>
            <button
              type="button"
              className={`mf-tool-btn ${tool === 'pen' ? 'is-active' : ''}`}
              onClick={() => setTool('pen')}
              title="钢笔批注"
            >
              <PenTool size={14} />
              <span>钢笔</span>
            </button>
            <button
              type="button"
              className={`mf-tool-btn ${tool === 'highlighter' ? 'is-active' : ''}`}
              onClick={() => setTool('highlighter')}
              title="荧光笔高亮"
            >
              <Highlighter size={14} />
              <span>荧光笔</span>
            </button>
            <button
              type="button"
              className={`mf-tool-btn ${tool === 'eraser' ? 'is-active' : ''}`}
              onClick={() => setTool('eraser')}
              title="橡皮擦"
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
              title="撤销一笔"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="mf-tool-icon-btn"
              disabled={strokes.length === 0}
              onClick={() => handleStrokesChange([])}
              title="清空本题笔记"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <div className="mf-annotatable-surface">
          <h2 className="mf-stem">
            {currentIdx + 1}. {activeQuestion.stem}
          </h2>

          <div className="mf-options-list">
            {activeQuestion.options.map((opt) => {
              const isSelected = userSel.includes(opt.key);
              const isTrueAns = activeQuestion.answer.includes(opt.key);
              let cls = '';
              if (session.submitted) {
                if (isTrueAns) cls = 'is-correct';
                else if (isSelected) cls = 'is-wrong';
              } else if (isSelected) {
                cls = 'is-selected';
              }
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={`mf-option-row ${cls}`}
                  onClick={() => toggleOption(activeQuestion, opt.key)}
                  disabled={session.submitted}
                >
                  <span className="mf-option-key">{opt.key}</span>
                  <span className="mf-option-text">{opt.text}</span>
                  {session.submitted && isTrueAns && <CheckCircle2 size={16} className="mf-opt-icon ok" />}
                  {session.submitted && isSelected && !isTrueAns && <XCircle size={16} className="mf-opt-icon bad" />}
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

        {/* Hybrid quick-choice bar when drawing during exam */}
        {tool !== 'choice' && !session.submitted && (
          <div className="mf-quick-pick-bar">
            <span>笔记模式下快捷选答：</span>
            {activeQuestion.options.map((o) => (
              <button
                key={o.key}
                type="button"
                className={`mf-quick-key ${userSel.includes(o.key) ? 'is-selected' : ''}`}
                onClick={() => toggleOption(activeQuestion, o.key)}
              >
                {o.key}
              </button>
            ))}
          </div>
        )}

        <div className="mf-card-actions">
          <div className="mf-card-actions-left">
            {!session.submitted && (
              <button
                type="button"
                className="mf-btn mf-btn-soft"
                onClick={() =>
                  setRevealedIds((prev) => ({
                    ...prev,
                    [activeQuestion.id]: !prev[activeQuestion.id],
                  }))
                }
              >
                {showExp ? <EyeOff size={14} /> : <Eye size={14} />}
                {showExp ? '隐藏参考答案' : '显示参考答案'}
              </button>
            )}
          </div>
          <div className="mf-card-actions-right">
            <button
              type="button"
              className="mf-btn mf-btn-ghost"
              disabled={currentPosInVisible <= 0}
              onClick={() => {
                if (currentPosInVisible > 0) setCurrentIdx(visibleIndices[currentPosInVisible - 1]);
              }}
            >
              ← 上一题
            </button>
            <button
              type="button"
              className="mf-btn mf-btn-primary"
              disabled={currentPosInVisible < 0 || currentPosInVisible >= visibleIndices.length - 1}
              onClick={() => {
                if (currentPosInVisible >= 0 && currentPosInVisible < visibleIndices.length - 1) {
                  setCurrentIdx(visibleIndices[currentPosInVisible + 1]);
                }
              }}
            >
              下一题 →
            </button>
          </div>
        </div>

        {showExp && (
          <QuestionExplanation
            question={activeQuestion}
            topic={dataset.topics[activeQuestion.topicId]}
            userSelected={userSel}
            submitted={session.submitted}
            isCorrect={qCorrect}
            noteSelfCheck={!session.submitted}
          />
        )}
      </article>
    </div>
  );
}
