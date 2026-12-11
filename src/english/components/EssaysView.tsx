import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Languages,
  Maximize2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { warmBookReader } from '../../components/bookPageCache';
import './essays.css';

interface EssayParagraph {
  role: string;
  en: string;
  zh: string;
}

interface VocabItem {
  term: string;
  pos?: string;
  meaning: string;
}

interface ExpressionItem {
  zh: string;
  en: string;
}

interface GoodSentenceItem {
  en: string;
  zh: string;
}

interface SentenceGroupItem {
  en: string;
  zh: string;
  tip?: string;
  tag?: string;
}

interface SentenceGroup {
  category: string;
  kind: 'sentence' | 'vocab';
  items: SentenceGroupItem[];
}

interface SprintEssay {
  id: string;
  group: 'partA' | 'partB' | 'sentences';
  num: string;
  title: string;
  shortTitle?: string;
  topicType?: string;
  pageRange: string;
  pdfPage: number;
  wordCount?: number;
  chartImage: string | null;
  chartCaption?: string;
  directions: string;
  promptQuote?: string;
  salutation?: { en: string; zh: string };
  signOff?: { en: string; zh: string };
  outline?: { part: string; hint: string }[];
  analysis: string;
  paragraphs?: EssayParagraph[];
  vocab: string;
  vocabItems?: VocabItem[];
  modelEssay: string;
  translation: string;
  expressions: string;
  expressionIntro?: string;
  expressionItems?: ExpressionItem[];
  goodSentences?: GoodSentenceItem[];
  sentenceGroups?: SentenceGroup[];
  fullText: string;
}

type ReciteMode = 'full' | 'clue' | 'blank';
type ExtraTab = 'vocab' | 'expressions' | 'analysis';

const DONE_KEY = 'kaoyan-eng-essays20-done-v1';
const GROUP_KEY = 'kaoyan-eng-essays20-group-v1';

let essaysPromise: Promise<SprintEssay[]> | null = null;
function loadEssays20(): Promise<SprintEssay[]> {
  if (!essaysPromise) {
    essaysPromise = fetch('/study-data/english-essays-20.json').then(
      (r) => r.json() as Promise<SprintEssay[]>
    );
  }
  return essaysPromise;
}

/**
 * Splits an English paragraph into sentences without breaking on abbreviations
 * (Prof., U.S., U.K., Mr., Dr., e.g.) or decimal numbers (0.79, 72.54).
 */
function splitEnglishSentences(text: string): string[] {
  const protectedText = text
    .replace(/\b(Prof|Mr|Mrs|Ms|Dr|St|No|vs|etc)\./g, '$1<DOT>')
    .replace(/\bU\.S\./g, 'U<DOT>S<DOT>')
    .replace(/\bU\.K\./g, 'U<DOT>K<DOT>')
    .replace(/(\d)\.(\d)/g, '$1<DOT>$2');

  const rawParts = protectedText.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  if (!rawParts) return [text];

  return rawParts
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);
}

/** For single-sentence paragraphs in clue mode, keep the first few words visible as a lead-in. */
function splitLeadWords(sentence: string, keepWords = 5): [string, string] {
  const words = sentence.split(/\s+/);
  if (words.length <= keepWords + 2) {
    const cut = Math.max(2, Math.floor(words.length / 2));
    return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
  }
  return [words.slice(0, keepWords).join(' '), words.slice(keepWords).join(' ')];
}

export function EssaysView({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<SprintEssay[]>([]);
  const [group, setGroup] = useState<'partA' | 'partB' | 'sentences'>(() => {
    try {
      const saved = localStorage.getItem(GROUP_KEY);
      if (saved === 'partA' || saved === 'partB' || saved === 'sentences') return saved;
    } catch {
      // ignore
    }
    return 'partB';
  });
  const [selectedId, setSelectedId] = useState<string>('');
  const [search, setSearch] = useState('');

  // Recitation controls
  const [reciteMode, setReciteMode] = useState<ReciteMode>('full');
  const [showZh, setShowZh] = useState(true);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(() => new Set());

  // Chart & accordion state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [mobileChartOpen, setMobileChartOpen] = useState(true);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(true);

  // Bottom learning tab
  const [extraTab, setExtraTab] = useState<ExtraTab>('vocab');

  // Functional sentences recall toggle
  const [hideSentenceEn, setHideSentenceEn] = useState(false);
  const [revealedSentenceKeys, setRevealedSentenceKeys] = useState<Set<string>>(() => new Set());

  // Persisted mastery set (strictly preserves kaoyan-eng-essays20-done-v1)
  const [doneIds, setDoneIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(DONE_KEY);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    let alive = true;
    loadEssays20().then((list) => {
      if (!alive) return;
      setItems(list);
      setSelectedId((prev) => {
        if (prev && list.some((x) => x.id === prev)) return prev;
        const firstInGroup = list.find((x) => x.group === group);
        return firstInGroup?.id || list[0]?.id || '';
      });
    });
    return () => {
      alive = false;
    };
  }, [group]);

  // Close Lightbox on Escape
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  const counts = useMemo(() => {
    const partB = items.filter((i) => i.group === 'partB');
    const partA = items.filter((i) => i.group === 'partA');
    const sentences = items.filter((i) => i.group === 'sentences');
    return {
      partB: partB.length,
      partBDone: partB.filter((i) => doneIds.has(i.id)).length,
      partA: partA.length,
      partADone: partA.filter((i) => doneIds.has(i.id)).length,
      sentences: sentences.length,
      sentencesDone: sentences.filter((i) => doneIds.has(i.id)).length,
    };
  }, [items, doneIds]);

  const visibleList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items.filter((it) => it.group === group);
    return items.filter((it) =>
      `${it.num} ${it.title} ${it.shortTitle || ''} ${it.topicType || ''} ${it.modelEssay} ${it.translation} ${it.vocab} ${it.expressions} ${it.fullText}`
        .toLowerCase()
        .includes(q)
    );
  }, [items, group, search]);

  const active = useMemo(() => {
    const matchInVisible = visibleList.find((i) => i.id === selectedId);
    if (matchInVisible) return matchInVisible;
    return visibleList[0] || items.find((i) => i.id === selectedId) || items[0] || null;
  }, [items, visibleList, selectedId]);

  const activeIndex = useMemo(
    () => (active ? visibleList.findIndex((i) => i.id === active.id) : -1),
    [visibleList, active]
  );

  // Reset per-essay transient state when switching essay
  useEffect(() => {
    if (!active) return;
    setRevealedKeys(new Set());
    setRevealedSentenceKeys(new Set());
    setLightboxOpen(false);
    setMobileChartOpen(true);
    if (active.vocabItems?.length) {
      setExtraTab('vocab');
    } else if (active.expressionItems?.length || active.goodSentences?.length) {
      setExtraTab('expressions');
    } else if (active.analysis) {
      setExtraTab('analysis');
    }
  }, [active?.id]);

  const switchGroup = (nextGroup: 'partA' | 'partB' | 'sentences') => {
    setGroup(nextGroup);
    setSearch('');
    try {
      localStorage.setItem(GROUP_KEY, nextGroup);
    } catch {
      // ignore
    }
    const first = items.find((x) => x.group === nextGroup);
    if (first) setSelectedId(first.id);
  };

  const toggleDone = (id: string) => {
    setDoneIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(DONE_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleOpenReader = () => {
    window.dispatchEvent(
      new CustomEvent('open-reader', {
        detail: { bookId: 'essays20', page: active?.pdfPage || 1 },
      })
    );
  };

  const toggleRevealKey = (key: string) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleWholeParagraph = (pIdx: number, sentencesCount: number) => {
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      if (reciteMode === 'blank') {
        const key = `p-${pIdx}`;
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }
      // clue mode: check if all hidden items in this paragraph are revealed
      const keys =
        sentencesCount <= 1
          ? [`p-${pIdx}-tail`]
          : Array.from({ length: sentencesCount - 1 }, (_, i) => `p-${pIdx}-s-${i + 1}`);
      const allOpen = keys.every((k) => next.has(k));
      keys.forEach((k) => {
        if (allOpen) next.delete(k);
        else next.add(k);
      });
      return next;
    });
  };

  const toggleSentenceReveal = (key: string) => {
    setRevealedSentenceKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderReciteControls = (essay: SprintEssay) => {
    const isDone = doneIds.has(essay.id);
    return (
      <>
        <div className="recite-control-bar">
          <div className="recite-mode-group" role="tablist" aria-label="背诵模式">
            <button
              type="button"
              role="tab"
              aria-selected={reciteMode === 'full'}
              className={`recite-mode-btn ${reciteMode === 'full' ? 'active' : ''}`}
              onClick={() => {
                setReciteMode('full');
                setRevealedKeys(new Set());
              }}
            >
              <Eye size={13} /> 显示全文
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reciteMode === 'clue'}
              className={`recite-mode-btn ${reciteMode === 'clue' ? 'active' : ''}`}
              onClick={() => {
                setReciteMode('clue');
                setRevealedKeys(new Set());
              }}
            >
              <Sparkles size={13} /> 首句提示背诵
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reciteMode === 'blank'}
              className={`recite-mode-btn ${reciteMode === 'blank' ? 'active' : ''}`}
              onClick={() => {
                setReciteMode('blank');
                setRevealedKeys(new Set());
                setShowZh(true);
              }}
            >
              <EyeOff size={13} /> 全遮默写
            </button>
          </div>

          <div className="recite-action-group">
            <button
              type="button"
              className={`recite-toggle-btn ${showZh ? 'active' : ''}`}
              onClick={() => setShowZh((v) => !v)}
            >
              <Languages size={13} /> {showZh ? '中英对照：开' : '中英对照：关'}
            </button>
            <button
              type="button"
              className={`recite-done-btn ${isDone ? 'done' : ''}`}
              onClick={() => toggleDone(essay.id)}
            >
              <CheckCircle2 size={14} />
              {isDone ? '已背熟' : '打卡已背'}
            </button>
          </div>
        </div>

        {reciteMode !== 'full' && (
          <div className="recite-tip-strip">
            <span>
              {reciteMode === 'clue'
                ? '首句提示模式：保留每段首句作为记忆锚点，点击任意米色遮罩句可单独核对。'
                : '全遮默写模式：看图或看下方中文译文默写，点击任意段落卡片即可揭晓英文原文。'}
            </span>
            {revealedKeys.size > 0 && (
              <button
                type="button"
                className="recite-reset-link"
                onClick={() => setRevealedKeys(new Set())}
              >
                <RotateCcw size={12} style={{ verticalAlign: '-2px', marginRight: '3px' }} />
                重新遮罩
              </button>
            )}
          </div>
        )}
      </>
    );
  };

  const renderParagraphCards = (essay: SprintEssay) => {
    const paragraphs = essay.paragraphs || [];
    if (!paragraphs.length) return null;

    return (
      <div className="para-cards-stack">
        {essay.salutation && (
          <div className="letter-edge-card">
            <div className="letter-edge-en">{essay.salutation.en}</div>
            {showZh && <div className="letter-edge-zh">{essay.salutation.zh}</div>}
          </div>
        )}

        {paragraphs.map((para, pIdx) => {
          const sentences = splitEnglishSentences(para.en);
          const isBlankRevealed = revealedKeys.has(`p-${pIdx}`);
          const clueKeys =
            sentences.length <= 1
              ? [`p-${pIdx}-tail`]
              : Array.from({ length: sentences.length - 1 }, (_, i) => `p-${pIdx}-s-${i + 1}`);
          const allClueOpen = clueKeys.every((k) => revealedKeys.has(k));

          return (
            <article key={para.role} className={`para-card para-idx-${pIdx % 3}`}>
              <div className="para-card-head">
                <span className="para-role-badge">{para.role}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {pIdx === 0 && essay.wordCount && (
                    <span className="essay-meta-chip">{essay.wordCount} words</span>
                  )}
                  {reciteMode !== 'full' && (
                    <button
                      type="button"
                      className="para-reveal-btn"
                      onClick={() => toggleWholeParagraph(pIdx, sentences.length)}
                    >
                      {reciteMode === 'blank'
                        ? isBlankRevealed
                          ? '重新遮罩'
                          : '揭晓本段'
                        : allClueOpen
                          ? '重新遮罩'
                          : '揭示本段'}
                    </button>
                  )}
                </div>
              </div>

              {reciteMode === 'full' && <div className="para-body-en">{para.en}</div>}

              {reciteMode === 'clue' && (
                <div className="para-body-en">
                  {sentences.length <= 1 ? (
                    (() => {
                      const [lead, tail] = splitLeadWords(sentences[0] || para.en);
                      const tailKey = `p-${pIdx}-tail`;
                      const isOpen = revealedKeys.has(tailKey);
                      return (
                        <>
                          <span className="cloze-lead">{lead}</span>{' '}
                          <span
                            role="button"
                            tabIndex={0}
                            className={`cloze-span ${isOpen ? 'revealed' : 'masked'}`}
                            title={isOpen ? '点击重新遮罩' : '点击揭示本句'}
                            onClick={() => toggleRevealKey(tailKey)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleRevealKey(tailKey);
                              }
                            }}
                          >
                            {tail}
                          </span>
                        </>
                      );
                    })()
                  ) : (
                    sentences.map((sent, sIdx) => {
                      if (sIdx === 0) {
                        return (
                          <span key={sIdx} className="cloze-lead">
                            {sent}{' '}
                          </span>
                        );
                      }
                      const sKey = `p-${pIdx}-s-${sIdx}`;
                      const isOpen = revealedKeys.has(sKey);
                      return (
                        <span key={sIdx}>
                          <span
                            role="button"
                            tabIndex={0}
                            className={`cloze-span ${isOpen ? 'revealed' : 'masked'}`}
                            title={isOpen ? '点击重新遮罩' : '点击揭示本句'}
                            onClick={() => toggleRevealKey(sKey)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleRevealKey(sKey);
                              }
                            }}
                          >
                            {sent}
                          </span>{' '}
                        </span>
                      );
                    })
                  )}
                </div>
              )}

              {reciteMode === 'blank' &&
                (isBlankRevealed ? (
                  <div className="para-body-en">{para.en}</div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    className="blank-para-mask"
                    onClick={() => toggleRevealKey(`p-${pIdx}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleRevealKey(`p-${pIdx}`);
                      }
                    }}
                  >
                    英文段落已遮罩 —— 请先口头回译或默写，点击此处揭晓第 {pIdx + 1} 段原文
                  </div>
                ))}

              {showZh && para.zh && <div className="para-body-zh">{para.zh}</div>}
            </article>
          );
        })}

        {essay.signOff && (
          <div className="letter-edge-card">
            <div className="letter-edge-en">{essay.signOff.en}</div>
            {showZh && <div className="letter-edge-zh">{essay.signOff.zh}</div>}
          </div>
        )}
      </div>
    );
  };

  const renderLearningTabs = (essay: SprintEssay) => {
    const hasVocab = (essay.vocabItems?.length || 0) > 0;
    const hasExp = (essay.expressionItems?.length || 0) > 0 || (essay.goodSentences?.length || 0) > 0;
    const hasAnalysis = Boolean(essay.analysis?.trim());
    if (!hasVocab && !hasExp && !hasAnalysis) return null;

    const currentTab: ExtraTab =
      (extraTab === 'vocab' && hasVocab) ||
      (extraTab === 'expressions' && hasExp) ||
      (extraTab === 'analysis' && hasAnalysis)
        ? extraTab
        : hasVocab
          ? 'vocab'
          : hasExp
            ? 'expressions'
            : 'analysis';

    return (
      <section className="study-extra-card" aria-label="词汇与拓展积累">
        <div className="study-extra-tabs" role="tablist">
          {hasVocab && (
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'vocab'}
              className={`study-extra-tab ${currentTab === 'vocab' ? 'active' : ''}`}
              onClick={() => setExtraTab('vocab')}
            >
              📖 核心词汇表 ({essay.vocabItems!.length})
            </button>
          )}
          {hasExp && (
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'expressions'}
              className={`study-extra-tab ${currentTab === 'expressions' ? 'active' : ''}`}
              onClick={() => setExtraTab('expressions')}
            >
              💡 拓展高分表达 & 好句 (
              {(essay.expressionItems?.length || 0) + (essay.goodSentences?.length || 0)})
            </button>
          )}
          {hasAnalysis && (
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'analysis'}
              className={`study-extra-tab ${currentTab === 'analysis' ? 'active' : ''}`}
              onClick={() => setExtraTab('analysis')}
            >
              📝 题目解读
            </button>
          )}
        </div>

        <div className="study-extra-body">
          {currentTab === 'vocab' && essay.vocabItems && (
            <div className="vocab-two-col">
              {essay.vocabItems.map((v, idx) => (
                <div key={`${v.term}-${idx}`} className="vocab-row-card">
                  <div className="vocab-left">
                    <span className="vocab-term">{v.term}</span>
                    {v.pos && <span className="vocab-pos">{v.pos}</span>}
                  </div>
                  <span className="vocab-meaning">{v.meaning}</span>
                </div>
              ))}
            </div>
          )}

          {currentTab === 'expressions' && (
            <div>
              {essay.expressionIntro && <p className="exp-intro">{essay.expressionIntro}</p>}

              {essay.expressionItems && essay.expressionItems.length > 0 && (
                <div className="exp-grid">
                  {essay.expressionItems.map((exp, idx) => (
                    <div key={idx} className="exp-card">
                      <div className="exp-zh">{exp.zh}</div>
                      <div className="exp-en">{exp.en}</div>
                    </div>
                  ))}
                </div>
              )}

              {essay.goodSentences && essay.goodSentences.length > 0 && (
                <>
                  <div className="good-sent-heading">✨ 话题高分好句积累</div>
                  <div className="good-sent-list">
                    {essay.goodSentences.map((gs, idx) => (
                      <div key={idx} className="good-sent-card">
                        <div className="good-sent-en">{gs.en}</div>
                        <div className="good-sent-zh">{gs.zh}</div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {currentTab === 'analysis' && essay.analysis && (
            <div className="analysis-prose">{essay.analysis}</div>
          )}
        </div>
      </section>
    );
  };

  const renderFooterNav = () => {
    if (visibleList.length <= 1 || activeIndex < 0) return null;
    const prevItem = activeIndex > 0 ? visibleList[activeIndex - 1] : null;
    const nextItem = activeIndex < visibleList.length - 1 ? visibleList[activeIndex + 1] : null;

    return (
      <div className="essay-footer-nav">
        <button
          type="button"
          className="essay-nav-btn"
          disabled={!prevItem}
          onClick={() => prevItem && setSelectedId(prevItem.id)}
        >
          <ChevronLeft size={15} />
          {prevItem ? `上一篇：${prevItem.num} ${prevItem.shortTitle || prevItem.title}` : '已是第一篇'}
        </button>
        <button
          type="button"
          className="essay-nav-btn"
          disabled={!nextItem}
          onClick={() => nextItem && setSelectedId(nextItem.id)}
        >
          {nextItem ? `下一篇：${nextItem.num} ${nextItem.shortTitle || nextItem.title}` : '已是最后一篇'}
          <ChevronRight size={15} />
        </button>
      </div>
    );
  };

  if (!items.length) {
    return (
      <div className="essays-page" style={{ textAlign: 'center', paddingTop: '70px', color: 'var(--ink-muted)' }}>
        正在加载《27 石雷鹏作文冲刺背诵 20 篇（英语二）》…
      </div>
    );
  }

  return (
    <div className="essays-page">
      {/* Compact Header */}
      <header className="essays-header">
        <div className="essays-header-left">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <div className="essays-title-wrap">
            <h1 className="essays-title">
              <BookOpen size={20} color="var(--navy)" />
              27 石雷鹏 · 英二作文冲刺背诵 20 篇
            </h1>
            <div className="essays-subtitle">
              <span>看图背文 · 三段结构精排</span>
              <span className="essays-progress-chip">
                <CheckCircle2 size={12} /> 已背熟 {doneIds.size} / {items.length}
              </span>
            </div>
          </div>
        </div>

        <div className="essays-header-actions">
          <button
            type="button"
            className="essays-reader-btn"
            onPointerEnter={() => warmBookReader('essays20', active?.pdfPage || 1)}
            onTouchStart={() => warmBookReader('essays20', active?.pdfPage || 1)}
            onClick={handleOpenReader}
          >
            <FileText size={14} /> 📖 网页阅读原书{active?.pdfPage ? ` (P.${active.pdfPage})` : ''}
          </button>
        </div>
      </header>

      {/* Segment Tabs + Search */}
      <div className="essays-toolbar">
        <div className="essays-segments" role="tablist" aria-label="作文板块切换">
          <button
            type="button"
            role="tab"
            aria-selected={!search && group === 'partB'}
            className={`essays-seg-btn ${!search && group === 'partB' ? 'active' : ''}`}
            onClick={() => switchGroup('partB')}
          >
            📊 大作文 10 篇 (Part B)
            <span className="essays-seg-count">
              {counts.partBDone}/{counts.partB}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!search && group === 'partA'}
            className={`essays-seg-btn ${!search && group === 'partA' ? 'active' : ''}`}
            onClick={() => switchGroup('partA')}
          >
            ✉️ 小作文 10 篇 (Part A)
            <span className="essays-seg-count">
              {counts.partADone}/{counts.partA}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!search && group === 'sentences'}
            className={`essays-seg-btn ${!search && group === 'sentences' ? 'active' : ''}`}
            onClick={() => switchGroup('sentences')}
          >
            ✨ 必背功能句 & 样题
            <span className="essays-seg-count">
              {counts.sentencesDone}/{counts.sentences}
            </span>
          </button>
        </div>

        <label className="essays-search-wrap" aria-label="搜索话题或表达">
          <Search size={14} color="var(--ink-muted)" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜话题、范文、词汇或功能句…"
          />
          {search && (
            <button
              type="button"
              className="essays-search-clear"
              aria-label="清空搜索"
              onClick={() => setSearch('')}
            >
              <X size={13} />
            </button>
          )}
        </label>
      </div>

      {/* Horizontal Topic Capsule Strip */}
      <nav className="essays-topic-strip" aria-label="题号导航">
        {visibleList.length === 0 ? (
          <div style={{ fontSize: '13px', color: 'var(--ink-muted)', padding: '6px 4px' }}>
            未找到匹配“{search}”的篇目，请换个关键词试试。
          </div>
        ) : (
          visibleList.map((it) => {
            const isActive = active?.id === it.id;
            const isDone = doneIds.has(it.id);
            return (
              <button
                key={it.id}
                type="button"
                className={`essays-topic-pill ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                onClick={() => setSelectedId(it.id)}
              >
                <span className="essays-pill-num">{it.num}</span>
                <span>{it.shortTitle || it.title}</span>
                {isDone && <CheckCircle2 size={13} className="essays-pill-done-icon" />}
              </button>
            );
          })
        )}
      </nav>

      {/* Main Content Stage */}
      {active && active.group === 'partB' && (
        <div className="partb-grid">
          {/* LEFT 44%: Sticky High-Res Chart & Topic Card */}
          <aside className="chart-stage-col">
            <div className={`chart-card ${mobileChartOpen ? '' : 'mobile-collapsed'}`}>
              <div className="chart-card-head">
                <div className="chart-card-badges">
                  <div className="chart-badge-group">
                    <span className="essay-type-badge">
                      Topic {active.num} · {active.topicType || '大作文'}
                    </span>
                    <span className="essay-meta-chip">{active.pageRange}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {active.chartImage && (
                      <button
                        type="button"
                        className="chart-mobile-toggle"
                        onClick={() => setLightboxOpen(true)}
                      >
                        <Maximize2 size={12} /> 放大
                      </button>
                    )}
                    <button
                      type="button"
                      className="chart-mobile-toggle"
                      onClick={() => setMobileChartOpen((v) => !v)}
                    >
                      {mobileChartOpen ? (
                        <>
                          <ChevronUp size={13} /> 收起图表
                        </>
                      ) : (
                        <>
                          <ChevronDown size={13} /> 展开图表
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <h2 className="chart-card-title">{active.title}</h2>
              </div>

              {active.chartImage && (
                <div className="chart-figure-wrap">
                  <button
                    type="button"
                    className="chart-figure-btn"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={`放大查看 ${active.title} 图表`}
                  >
                    <img
                      src={active.chartImage}
                      alt={active.chartCaption || active.title}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="chart-zoom-hint">
                      <Maximize2 size={11} /> 点击放大看图
                    </span>
                  </button>
                  {active.chartCaption && <p className="chart-caption">{active.chartCaption}</p>}
                </div>
              )}

              {/* Collapsible Outline (快速构思) */}
              {active.outline && active.outline.length > 0 && (
                <div className="chart-accordion">
                  <button
                    type="button"
                    className="chart-accordion-trigger"
                    onClick={() => setOutlineOpen((v) => !v)}
                    aria-expanded={outlineOpen}
                  >
                    <span>🧭 三段快速构思（看图背诵提纲）</span>
                    {outlineOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {outlineOpen && (
                    <div className="chart-accordion-body">
                      <div className="outline-list">
                        {active.outline.map((row) => (
                          <div key={row.part} className="outline-row">
                            <span className="outline-tag">{row.part}</span>
                            <span>{row.hint}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Directions */}
              {active.directions && (
                <div className="chart-accordion">
                  <button
                    type="button"
                    className="chart-accordion-trigger"
                    onClick={() => setDirectionsOpen((v) => !v)}
                    aria-expanded={directionsOpen}
                  >
                    <span>📌 Directions（审题指令）</span>
                    {directionsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {directionsOpen && (
                    <div className="chart-accordion-body">
                      <p className="directions-text">{active.directions}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* RIGHT 56%: Structured 3-Paragraph Recitation Area */}
          <main className="recite-col">
            {renderReciteControls(active)}
            {renderParagraphCards(active)}
            {renderLearningTabs(active)}
            {renderFooterNav()}
          </main>
        </div>
      )}

      {/* PART A & SAMPLE ESSAY: Centered Book-Grade Single Column */}
      {active && (active.group === 'partA' || (active.group === 'sentences' && !active.sentenceGroups?.length)) && (
        <div className="parta-shell">
          <section className="parta-hero-card">
            <div className="parta-hero-top">
              <div>
                <div className="chart-badge-group">
                  <span className="essay-type-badge amber">
                    {active.group === 'partA'
                      ? `小作文 Topic ${active.num} · ${active.topicType || 'Part A'}`
                      : `${active.num} · ${active.topicType || '模拟样题'}`}
                  </span>
                  <span className="essay-meta-chip">{active.pageRange}</span>
                  {active.wordCount && <span className="essay-meta-chip">{active.wordCount} words</span>}
                </div>
                <h2 className="parta-hero-title">{active.title}</h2>
              </div>
            </div>

            {active.directions && (
              <div className="directions-box">
                <div className="directions-box-label">📌 Directions · 审题要求</div>
                <p className="directions-text">{active.directions}</p>
                {active.promptQuote && <div className="prompt-quote-box">{active.promptQuote}</div>}
              </div>
            )}
          </section>

          {renderReciteControls(active)}
          {renderParagraphCards(active)}
          {renderLearningTabs(active)}
          {renderFooterNav()}
        </div>
      )}

      {/* FUNCTIONAL SENTENCES (fn-a / fn-b): Categorized Card Lists */}
      {active && active.group === 'sentences' && active.sentenceGroups && active.sentenceGroups.length > 0 && (
        <div className="sentences-shell">
          <section className="sentences-hero">
            <div>
              <div className="chart-badge-group">
                <span className="essay-type-badge">{active.topicType || '必背功能句'}</span>
                <span className="essay-meta-chip">{active.pageRange}</span>
                <span className="essay-meta-chip">共 {active.sentenceGroups.length} 个分类</span>
              </div>
              <h2>{active.title}</h2>
            </div>

            <div className="recite-action-group">
              <button
                type="button"
                className={`recite-toggle-btn ${hideSentenceEn ? 'active' : ''}`}
                onClick={() => {
                  setHideSentenceEn((v) => !v);
                  setRevealedSentenceKeys(new Set());
                }}
              >
                {hideSentenceEn ? <Eye size={13} /> : <EyeOff size={13} />}
                {hideSentenceEn ? '显示全部英文句型' : '隐藏英文看中文背句'}
              </button>
              <button
                type="button"
                className={`recite-done-btn ${doneIds.has(active.id) ? 'done' : ''}`}
                onClick={() => toggleDone(active.id)}
              >
                <CheckCircle2 size={14} />
                {doneIds.has(active.id) ? '已背熟' : '打卡已背'}
              </button>
            </div>
          </section>

          {/* Category Quick Jump TOC */}
          <div className="sentences-toc" aria-label="功能句分类目录">
            {active.sentenceGroups.map((sg, gIdx) => (
              <button
                key={sg.category}
                type="button"
                className="sentences-toc-pill"
                onClick={() => {
                  const el = document.getElementById(`sg-${active.id}-${gIdx}`);
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                {sg.category}
              </button>
            ))}
          </div>

          {active.sentenceGroups.map((sg, gIdx) => (
            <section key={sg.category} id={`sg-${active.id}-${gIdx}`} className="sent-group-card">
              <div className="sent-group-head">
                <h3 className="sent-group-title">{sg.category}</h3>
                <span className="sent-group-count">{sg.items.length} 条</span>
              </div>

              {sg.kind === 'vocab' ? (
                <div className="sent-vocab-grid">
                  {sg.items.map((item, iIdx) => {
                    const key = `${gIdx}-${iIdx}`;
                    const masked = hideSentenceEn && !revealedSentenceKeys.has(key);
                    return (
                      <div key={key} className="exp-card">
                        <div className="exp-zh">
                          {item.tag && (
                            <span className="sent-item-tag" style={{ marginRight: '6px', marginBottom: 0 }}>
                              {item.tag}
                            </span>
                          )}
                          {item.zh}
                        </div>
                        {masked ? (
                          <div
                            role="button"
                            tabIndex={0}
                            className="sent-item-en masked"
                            style={{ marginTop: '4px', marginBottom: 0 }}
                            onClick={() => toggleSentenceReveal(key)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleSentenceReveal(key);
                              }
                            }}
                          >
                            点击揭晓英文表达
                          </div>
                        ) : (
                          <div className="exp-en">{item.en}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="sent-items-list">
                  {sg.items.map((item, iIdx) => {
                    const key = `${gIdx}-${iIdx}`;
                    const masked = hideSentenceEn && !revealedSentenceKeys.has(key);
                    return (
                      <div key={key} className="sent-item-row">
                        {item.tag && <span className="sent-item-tag">{item.tag}</span>}
                        {masked ? (
                          <div
                            role="button"
                            tabIndex={0}
                            className="sent-item-en masked"
                            onClick={() => toggleSentenceReveal(key)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleSentenceReveal(key);
                              }
                            }}
                          >
                            英文句型已遮罩 · 点击揭晓原文
                          </div>
                        ) : (
                          <div className="sent-item-en">{item.en}</div>
                        )}
                        <div className="sent-item-zh">{item.zh}</div>
                        {item.tip && <div className="sent-item-tip">💡 替换提示：{item.tip}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}

          {renderFooterNav()}
        </div>
      )}

      {/* Fullscreen Lightbox for Chart Zoom (Zero backdrop-filter) */}
      {lightboxOpen && active?.chartImage && (
        <div
          className="chart-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${active.title} 高清大图`}
          onClick={() => setLightboxOpen(false)}
        >
          <div className="chart-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="chart-lightbox-bar">
              <span className="chart-lightbox-title">
                Topic {active.num} · {active.title}
              </span>
              <button
                type="button"
                className="chart-lightbox-close"
                onClick={() => setLightboxOpen(false)}
              >
                <X size={15} /> 关闭
              </button>
            </div>
            <div className="chart-lightbox-stage">
              <img src={active.chartImage} alt={active.chartCaption || active.title} decoding="async" />
            </div>
            {active.chartCaption && <div className="chart-lightbox-foot">{active.chartCaption}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
