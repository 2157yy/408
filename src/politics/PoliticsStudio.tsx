import { useEffect, useMemo, useState } from 'react';
import { warmBookReader } from '../components/bookPageCache';
import { BookReader, openInPageReader } from '../components/BookReader';
import { InteractiveMindMap } from '../components/InteractiveMindMap';
import { MarkdownNoteViewer, type StudyNoteDoc } from '../components/MarkdownNoteViewer';
import { POLITICS_MINDMAP } from '../data/mindmaps';

type PolTab = 'xiaosi' | 'xiao8' | 'books' | 'mindmap';
type XiaosiSub = 'mayuan-paper' | 'mayuan-topic' | 'xinsixiang' | 'hw-slides' | 'note-slides' | 'my-daibei';

interface XiaosiSection {
  id: string;
  title: string;
  body: string;
}

type ReciteSegment =
  | { kind: 'prompt'; variant: 'q' | 'key' | 'intro'; text: string }
  | { kind: 'answer'; blockIndex: number; lines: string[] };

const QUESTION_LINE_RE = /^(（\d+）|\(\d+\)|原理\s*\d+|一、有明确押题|二、没有明确押题)/;
const KEY_LINE_RE = /^(关键词|考什么|适用范围|背诵口诀)/;

function splitReciteSegments(item: XiaosiSection): { segments: ReciteSegment[]; answerCount: number } {
  const lines = item.body.split('\n').filter(Boolean);
  if (item.id === 'intro') {
    return {
      segments: lines.map((text) => ({ kind: 'prompt', variant: 'intro', text })),
      answerCount: 0,
    };
  }

  const segments: ReciteSegment[] = [];
  let currentAnswer: string[] | null = null;
  let answerCount = 0;

  const flushAnswer = () => {
    if (currentAnswer && currentAnswer.length > 0) {
      segments.push({ kind: 'answer', blockIndex: answerCount, lines: currentAnswer });
      answerCount += 1;
      currentAnswer = null;
    }
  };

  for (const ln of lines) {
    if (QUESTION_LINE_RE.test(ln)) {
      flushAnswer();
      segments.push({ kind: 'prompt', variant: 'q', text: ln });
    } else if (KEY_LINE_RE.test(ln)) {
      flushAnswer();
      segments.push({ kind: 'prompt', variant: 'key', text: ln });
    } else {
      if (!currentAnswer) currentAnswer = [];
      currentAnswer.push(ln);
    }
  }
  flushAnswer();

  return { segments, answerCount };
}

function getAnswerBlockKey(bookId: string, itemId: string, blockIndex: number) {
  return `${bookId}:${itemId}:${blockIndex}`;
}

interface XiaosiData {
  mayuanByPaper: XiaosiSection[];
  mayuanByTopic: XiaosiSection[];
  xinsixiang: XiaosiSection[];
  handwrittenSlides: string[];
  annotatedSlides: string[];
}

interface Xiao8OcrDeck {
  set: number;
  kind: 'single' | 'multi' | 'both';
  filename: string;
  pageCount: number;
  pages: string[];
}

interface CleanTocEntry {
  title: string;
  page: number;
  level: number;
  bookPage?: number;
  part?: string;
}

interface PoliticsBookItem {
  id: string;
  bookId?: string;
  title: string;
  pages: number;
  sizeMB: number;
  summary: string;
  tocText: string;
  toc?: CleanTocEntry[];
}

interface Xiao8SetMeta {
  set: number;
  title: string;
  noteId: string | null;
  singleBookId?: string;
  multiBookId?: string | null;
}

interface PoliticsBooksData {
  books: PoliticsBookItem[];
  xiao8Sets: Xiao8SetMeta[];
}

let cachePromise: Promise<[XiaosiData, StudyNoteDoc[], PoliticsBooksData, Xiao8OcrDeck[]]> | null = null;
function loadPoliticsData() {
  if (!cachePromise) {
    cachePromise = Promise.all([
      fetch('/study-data/xiaosi.json').then((r) => r.json() as Promise<XiaosiData>),
      fetch('/study-data/politics-notes.json').then((r) => r.json() as Promise<StudyNoteDoc[]>),
      fetch('/study-data/politics-books.json').then((r) => r.json() as Promise<PoliticsBooksData>),
      fetch('/study-data/xiao8-ocr.json')
        .then((r) => (r.ok ? (r.json() as Promise<Xiao8OcrDeck[]>) : []))
        .catch(() => [] as Xiao8OcrDeck[]),
    ]);
  }
  return cachePromise;
}

const POLITICS_BOOK_SWITCHER = [
  { id: 'xiao-up', label: '📘 肖秀荣背诵手册 · 上册 (238页)', pages: 238 },
  { id: 'xiao-down', label: '📕 肖秀荣背诵手册 · 下册 (168页)', pages: 168 },
  { id: 'xutao', label: '📒 27 徐涛核心背诵笔记 (321页)', pages: 321 },
];

export interface PoliticsStudioProps {
  activeSubTab?: PolTab;
  onSubTabChange?: (t: PolTab) => void;
}

export function PoliticsStudio({ activeSubTab, onSubTabChange }: PoliticsStudioProps) {
  const [tab, setTab] = useState<PolTab>(activeSubTab || 'xiaosi');
  const [xiaosiSub, setXiaosiSub] = useState<XiaosiSub>('mayuan-paper');
  const [selectedSet, setSelectedSet] = useState(1);
  const [xiao8Kind, setXiao8Kind] = useState<'notes' | 'single' | 'multi'>('notes');
  const [xiao8Search, setXiao8Search] = useState('');
  const [reciteMask, setReciteMask] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [slideIdx, setSlideIdx] = useState(0);
  const [zoomSlide, setZoomSlide] = useState<string | null>(null);
  const [activePolBookId, setActivePolBookId] = useState<string>('xiao-up');
  const [activePolBookJump, setActivePolBookJump] = useState<{ bookId: string; page: number; nonce: number } | null>(null);
  const [expandedBookToc, setExpandedBookToc] = useState<Record<string, boolean>>({});
  const [data, setData] = useState<{
    xiaosi: XiaosiData;
    notes: StudyNoteDoc[];
    books: PoliticsBooksData;
    xiao8Ocr: Xiao8OcrDeck[];
  } | null>(null);

  useEffect(() => {
    if (activeSubTab) setTab(activeSubTab);
  }, [activeSubTab]);

  useEffect(() => {
    let alive = true;
    loadPoliticsData().then(([xiaosi, notes, books, xiao8Ocr]) => {
      if (alive) setData({ xiaosi, notes, books, xiao8Ocr });
    });
    return () => {
      alive = false;
    };
  }, []);

  const switchTab = (next: PolTab) => {
    setTab(next);
    onSubTabChange?.(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const myDaibeiNote = useMemo(
    () => data?.notes.find((n) => n.id === 'pol-daibei-cailiao') || null,
    [data]
  );

  const currentSetMeta = useMemo(
    () => data?.books.xiao8Sets.find((s) => s.set === selectedSet) || null,
    [data, selectedSet]
  );

  const currentSetNote = useMemo(
    () => (currentSetMeta?.noteId ? data?.notes.find((n) => n.id === currentSetMeta.noteId) || null : null),
    [data, currentSetMeta]
  );

  const currentSetDecks = useMemo(
    () => (data?.xiao8Ocr || []).filter((d) => d.set === selectedSet),
    [data, selectedSet]
  );

  const activeDeck = useMemo(() => {
    if (xiao8Kind === 'single') {
      return currentSetDecks.find((d) => d.kind === 'single' || d.kind === 'both') || null;
    }
    if (xiao8Kind === 'multi') {
      return currentSetDecks.find((d) => d.kind === 'multi' || d.kind === 'both') || null;
    }
    return null;
  }, [currentSetDecks, xiao8Kind]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCardReveal = (keys: string[], allRevealed: boolean) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (allRevealed) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };

  if (!data) {
    return (
      <div className="app-shell">
        <div className="empty-state">
          <div>✳</div>
          <h2>正在加载考研政治冲刺资料库…</h2>
        </div>
      </div>
    );
  }

  const renderXiaosiCards = (items: XiaosiSection[], bookId: string, heading: string) => (
    <div className="pol-cards-wrap">
      <div className="pol-subbar">
        <div>
          <h3>{heading}</h3>
          <p>支持仅遮罩答案进行背诵自测，保留题目与考点提示；也可直接打开原版 PDF 划重点批注。</p>
        </div>
        <div className="pol-subbar-actions">
          <button
            type="button"
            className={`md-filter-btn ${reciteMask ? 'active' : ''}`}
            onClick={() => {
              setReciteMask((v) => !v);
              setRevealedIds(new Set());
            }}
          >
            {reciteMask ? '👁 退出背诵遮罩' : '🎯 开启背诵遮罩自测'}
          </button>
          <button
            type="button"
            className="cloud-pdf-link"
            onPointerEnter={() => warmBookReader(bookId, 1)}
            onTouchStart={() => warmBookReader(bookId, 1)}
            onClick={() => openInPageReader(bookId, 1)}
          >
            📖 网页直读原版 PDF（可批注）
          </button>
        </div>
      </div>

      <div className="pol-card-list">
        {items.map((item) => {
          const { segments, answerCount } = splitReciteSegments(item);
          const cardBlockKeys = Array.from({ length: answerCount }, (_, i) =>
            getAnswerBlockKey(bookId, item.id, i)
          );
          const allCardRevealed = answerCount > 0 && cardBlockKeys.every((k) => revealedIds.has(k));

          return (
            <article key={item.id} className="pol-recite-card">
              <div className="pol-recite-head">
                <h4>{item.title}</h4>
                {reciteMask && answerCount > 0 && (
                  <button
                    type="button"
                    className="pol-reveal-btn"
                    onClick={() => toggleCardReveal(cardBlockKeys, allCardRevealed)}
                  >
                    {allCardRevealed
                      ? answerCount > 1
                        ? '全部重新遮住'
                        : '重新遮住'
                      : answerCount > 1
                        ? '显示全部答案'
                        : '点击显示答案'}
                  </button>
                )}
              </div>
              <div className="pol-recite-body">
                {segments.map((seg, idx) => {
                  if (seg.kind === 'prompt') {
                    return (
                      <p
                        key={`p-${idx}`}
                        className={
                          seg.variant === 'q'
                            ? 'pol-line-q'
                            : seg.variant === 'key'
                              ? 'pol-line-key'
                              : 'pol-line-text'
                        }
                      >
                        {seg.text}
                      </p>
                    );
                  }

                  const blockKey = getAnswerBlockKey(bookId, item.id, seg.blockIndex);
                  const blockMasked = reciteMask && !revealedIds.has(blockKey);

                  if (!reciteMask) {
                    return (
                      <div key={`a-${seg.blockIndex}`} className="pol-answer-block">
                        {seg.lines.map((ln, lineIdx) => (
                          <p key={lineIdx} className="pol-line-text">
                            {ln}
                          </p>
                        ))}
                      </div>
                    );
                  }

                  if (blockMasked) {
                    return (
                      <div key={`a-${seg.blockIndex}`} className="pol-answer-block masked">
                        <div className="pol-answer-blur" aria-hidden="true">
                          {seg.lines.map((ln, lineIdx) => (
                            <p key={lineIdx} className="pol-line-text">
                              {ln}
                            </p>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="pol-answer-mask-trigger"
                          onClick={() => toggleReveal(blockKey)}
                        >
                          <span>👁 点击显示答案</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div key={`a-${seg.blockIndex}`} className="pol-answer-block revealed">
                      {answerCount > 1 && (
                        <div className="pol-answer-inline-bar">
                          <button
                            type="button"
                            className="pol-reveal-inline-btn"
                            onClick={() => toggleReveal(blockKey)}
                          >
                            重新遮住
                          </button>
                        </div>
                      )}
                      {seg.lines.map((ln, lineIdx) => (
                        <p key={lineIdx} className="pol-line-text">
                          {ln}
                        </p>
                      ))}
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );

  const renderSlideDeck = (slides: string[], title: string, bookId: string) => {
    const safeIdx = Math.min(slideIdx, Math.max(0, slides.length - 1));
    return (
      <div className="pol-slides-wrap">
        <div className="pol-subbar">
          <div>
            <h3>{title}（共 {slides.length} 页）</h3>
            <p>已高清转为手机/iPad 极速加载课件，点击图片可放大，也可打开网页批注阅读器划重点。</p>
          </div>
          <div className="pol-subbar-actions">
            <button
              type="button"
              className="cloud-pdf-link"
              onPointerEnter={() => warmBookReader(bookId, safeIdx + 1)}
              onTouchStart={() => warmBookReader(bookId, safeIdx + 1)}
              onClick={() => openInPageReader(bookId, safeIdx + 1)}
            >
              🖍 在网页批注阅读器中打开
            </button>
          </div>
        </div>

        <div className="slide-pager">
          <button type="button" disabled={safeIdx <= 0} onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}>
            ← 上一页
          </button>
          <span>第 <strong>{safeIdx + 1}</strong> / {slides.length} 页</span>
          <button type="button" disabled={safeIdx >= slides.length - 1} onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}>
            下一页 →
          </button>
        </div>

        <div className="slide-main-frame">
          <button type="button" className="md-img-btn" onClick={() => setZoomSlide(slides[safeIdx])}>
            <img src={slides[safeIdx]} alt={`${title} 第 ${safeIdx + 1} 页`} decoding="async" />
          </button>
        </div>

        <div className="slide-thumb-strip">
          {slides.map((src, idx) => (
            <button
              key={src}
              type="button"
              className={`slide-thumb ${idx === safeIdx ? 'active' : ''}`}
              onClick={() => setSlideIdx(idx)}
            >
              <img src={src} alt={`第 ${idx + 1} 页`} loading="lazy" decoding="async" />
              <span>P.{idx + 1}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <header className="masthead compact-masthead">
        <div className="hero-copy">
          <div className="eyebrow">2027 KAOYAN POLITICS · 大牙肖四带背 · 肖八 1–8 套 · 网页直读背诵手册</div>
          <h1>考研政治冲刺与大牙带背工作台</h1>
          <p>
            集中收纳肖四大牙分析题带背、肖八 1–8 套单多选课件与个人刷题笔记、
            肖秀荣上下册 & 徐涛核心背诵笔记网页直读批注，以及横向缩放政治五科全景思维导图。
          </p>
        </div>
        <div className="hero-stats">
          <span><b>5</b> 份肖四大牙资料</span>
          <i>·</i>
          <span><b>8</b> 套肖八全集</span>
          <i>·</i>
          <span><b>3</b> 本内嵌直读背诵手册</span>
          <i>·</i>
          <span><b>5</b> 科横向思维导图</span>
        </div>
      </header>

      <nav className="top-tabs" aria-label="考研政治模块切换">
        <button type="button" className={tab === 'xiaosi' ? 'selected' : ''} onClick={() => switchTab('xiaosi')}>
          <span>01</span> 肖四 · 大牙带背
        </button>
        <button type="button" className={tab === 'xiao8' ? 'selected' : ''} onClick={() => switchTab('xiao8')}>
          <span>02</span> 肖八精刷 (1–8套)
        </button>
        <button type="button" className={tab === 'books' ? 'selected' : ''} onClick={() => switchTab('books')}>
          <span>03</span> 政治背诵手册
        </button>
        <button type="button" className={tab === 'mindmap' ? 'selected' : ''} onClick={() => switchTab('mindmap')}>
          <span>04</span> 全科思维导图
        </button>
      </nav>

      {/* ==================== TAB 1: 肖四 · 大牙带背 ==================== */}
      {tab === 'xiaosi' && (
        <main className="pol-view">
          <div className="lab-filter-bar" role="tablist" aria-label="肖四大牙资料切换">
            {[
              { key: 'mayuan-paper' as XiaosiSub, label: '马原大牙带背 · 按套卷' },
              { key: 'mayuan-topic' as XiaosiSub, label: '马原大牙带背 · 按知识板块' },
              { key: 'xinsixiang' as XiaosiSub, label: '新思想分析题带背' },
              { key: 'hw-slides' as XiaosiSub, label: '马原手写课件 (15页)' },
              { key: 'note-slides' as XiaosiSub, label: '新思想笔记课件 (5页)' },
              { key: 'my-daibei' as XiaosiSub, label: '我的肖带背材料题笔记' },
            ].map((it) => (
              <button
                key={it.key}
                type="button"
                className={`lab-filter-pill ${xiaosiSub === it.key ? 'active' : ''}`}
                onClick={() => {
                  setXiaosiSub(it.key);
                  setSlideIdx(0);
                }}
              >
                {it.label}
              </button>
            ))}
          </div>

          {xiaosiSub === 'mayuan-paper' &&
            renderXiaosiCards(
              data.xiaosi.mayuanByPaper,
              'xs-set',
              '27 肖四马原分析题 · 大牙带背（按 1–4 套卷整理）'
            )}
          {xiaosiSub === 'mayuan-topic' &&
            renderXiaosiCards(
              data.xiaosi.mayuanByTopic,
              'xs-topic',
              '27 肖四马原分析题 · 大牙带背（唯物论/辩证法/认识论/唯物史观板块）'
            )}
          {xiaosiSub === 'xinsixiang' &&
            renderXiaosiCards(
              data.xiaosi.xinsixiang,
              'xs-new-plain',
              '27 肖四新思想分析题带背（关键词 + 答题素材）'
            )}
          {xiaosiSub === 'hw-slides' &&
            renderSlideDeck(
              data.xiaosi.handwrittenSlides,
              '27 考研肖四马原分析题带背 · 手写课件',
              'xs-hand'
            )}
          {xiaosiSub === 'note-slides' &&
            renderSlideDeck(
              data.xiaosi.annotatedSlides,
              '27 肖四新思想分析题带背 · 有笔记版课件',
              'xs-new-note'
            )}
          {xiaosiSub === 'my-daibei' && myDaibeiNote && <MarkdownNoteViewer note={myDaibeiNote} />}
        </main>
      )}

      {/* ==================== TAB 2: 肖八精刷 (第 1–8 套) ==================== */}
      {tab === 'xiao8' && (
        <main className="pol-view">
          <div className="lab-filter-bar" role="tablist" aria-label="肖八套卷选择">
            {data.books.xiao8Sets.map((s) => (
              <button
                key={s.set}
                type="button"
                className={`lab-filter-pill ${selectedSet === s.set ? 'active' : ''}`}
                onClick={() => {
                  setSelectedSet(s.set);
                  setXiao8Kind(s.noteId ? 'notes' : 'single');
                  setXiao8Search('');
                }}
              >
                <span>{s.title}</span>
                {s.noteId && <em>含笔记</em>}
              </button>
            ))}
          </div>

          {currentSetMeta && (
            <div className="pol-subbar">
              <div className="pol-subbar-actions">
                {currentSetNote && (
                  <button
                    type="button"
                    className={`md-filter-btn ${xiao8Kind === 'notes' ? 'active' : ''}`}
                    onClick={() => setXiao8Kind('notes')}
                  >
                    📝 我的刷题笔记与截图 ({currentSetNote.imageCount}图)
                  </button>
                )}
                <button
                  type="button"
                  className={`md-filter-btn ${xiao8Kind === 'single' ? 'active' : ''}`}
                  onClick={() => setXiao8Kind('single')}
                >
                  📄 {currentSetMeta.set === 8 ? '单选 + 多选课件文字版' : '单选课件文字版'}
                </button>
                {currentSetMeta.set !== 8 && (
                  <button
                    type="button"
                    className={`md-filter-btn ${xiao8Kind === 'multi' ? 'active' : ''}`}
                    onClick={() => setXiao8Kind('multi')}
                  >
                    📄 多选课件文字版
                  </button>
                )}
              </div>
              <div className="pol-subbar-actions">
                {currentSetMeta.singleBookId && (
                  <button
                    type="button"
                    className="cloud-pdf-link"
                    onPointerEnter={() => warmBookReader(currentSetMeta.singleBookId!, 1)}
                    onTouchStart={() => warmBookReader(currentSetMeta.singleBookId!, 1)}
                    onClick={() => openInPageReader(currentSetMeta.singleBookId!, 1)}
                  >
                    📖 {currentSetMeta.set === 8 ? '网页直读单多选原版课件' : '网页直读单选原版课件'}
                  </button>
                )}
                {currentSetMeta.multiBookId && (
                  <button
                    type="button"
                    className="cloud-pdf-link"
                    onPointerEnter={() => warmBookReader(currentSetMeta.multiBookId!, 1)}
                    onTouchStart={() => warmBookReader(currentSetMeta.multiBookId!, 1)}
                    onClick={() => openInPageReader(currentSetMeta.multiBookId!, 1)}
                  >
                    📖 网页直读多选原版课件
                  </button>
                )}
              </div>
            </div>
          )}

          {xiao8Kind === 'notes' && currentSetNote ? (
            <MarkdownNoteViewer note={currentSetNote} />
          ) : activeDeck ? (
            <div className="pol-ocr-deck">
              <div className="md-note-controls">
                <label className="mm-search" style={{ maxWidth: '360px' }}>
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    value={xiao8Search}
                    onChange={(e) => setXiao8Search(e.target.value)}
                    placeholder={`在 ${activeDeck.filename} 中搜索题号或考点关键词…`}
                  />
                </label>
                <span className="md-stat-pill">共 {activeDeck.pageCount} 页课件已识别为可搜文本</span>
              </div>
              <div className="pol-card-list">
                {activeDeck.pages
                  .map((txt, idx) => ({ page: idx + 1, txt }))
                  .filter((p) => !xiao8Search.trim() || p.txt.toLowerCase().includes(xiao8Search.trim().toLowerCase()))
                  .map((p) => (
                    <article key={p.page} className="pol-recite-card">
                      <div className="pol-recite-head">
                        <h4>第 {p.page} 页 · {activeDeck.filename.replace(/\.pdf$/i, '')}</h4>
                        <button
                          type="button"
                          className="pol-reveal-btn"
                          onClick={() => {
                            const bid =
                              xiao8Kind === 'multi'
                                ? currentSetMeta?.multiBookId || currentSetMeta?.singleBookId
                                : currentSetMeta?.singleBookId;
                            if (bid) openInPageReader(bid, p.page);
                          }}
                        >
                          查看本页原图
                        </button>
                      </div>
                      <pre className="pol-ocr-pre">{p.txt}</pre>
                    </article>
                  ))}
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p>点击上方「📖 网页直读原版课件」即可直接在网页中高清浏览并批注。</p>
            </div>
          )}
        </main>
      )}

      {/* ==================== TAB 3: 政治背诵手册（网页内嵌直读 + 批注 + 干净目录速查） ==================== */}
      {tab === 'books' && (
        <main className="pol-view">
          <div id="pol-inline-reader">
            <BookReader
              key={activePolBookJump ? `${activePolBookJump.bookId}-${activePolBookJump.nonce}` : activePolBookId}
              bookId={activePolBookId}
              initialPage={activePolBookJump?.bookId === activePolBookId ? activePolBookJump.page : undefined}
              mode="inline"
              bookSwitcher={POLITICS_BOOK_SWITCHER}
              onBookChange={(nextId) => {
                setActivePolBookId(nextId);
                setActivePolBookJump(null);
              }}
            />
          </div>

          <section className="pol-clean-toc-section">
            <div className="pol-subbar" style={{ marginTop: '18px' }}>
              <div>
                <h3>📚 三册背诵手册 · 干净目录速查（点击任意专题直接跳至对应书页）</h3>
                <p>已彻底清除原书 CIP 版权、打印广告、QQ 群等杂信息，仅保留纯净章节结构。</p>
              </div>
            </div>

            <div className="pol-books-grid">
              {data.books.books.map((bk) => {
                const bid = bk.bookId || (bk.id === 'xutao-27' ? 'xutao' : bk.id);
                const tocOpen = Boolean(expandedBookToc[bk.id]);
                const entries = bk.toc || [];
                const topicCount = entries.filter((e) => e.level > 0).length;
                return (
                  <article key={bk.id} className="pol-book-card">
                    <div className="pol-book-top">
                      <span className="md-cat-pill">{bk.pages} 页 · {topicCount} 个专题</span>
                      <button
                        type="button"
                        className="cloud-pdf-link primary"
                        onClick={() => {
                          setActivePolBookId(bid);
                          setActivePolBookJump({ bookId: bid, page: 1, nonce: Date.now() });
                          document.getElementById('pol-inline-reader')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                      >
                        📖 切到此书阅读
                      </button>
                    </div>
                    <h3>{bk.title}</h3>
                    <p className="pol-book-desc">{bk.summary}</p>
                    <button
                      type="button"
                      className="md-filter-btn"
                      onClick={() => setExpandedBookToc((prev) => ({ ...prev, [bk.id]: !prev[bk.id] }))}
                    >
                      {tocOpen ? '收起干净目录 ▲' : `展开干净目录 (${topicCount} 项) ▼`}
                    </button>
                    {tocOpen && entries.length > 0 && (
                      <div className="pol-toc-clean-list">
                        {entries.map((entry, idx) =>
                          entry.level === 0 ? (
                            <div key={idx} className="pol-toc-part-title">
                              {entry.title}
                            </div>
                          ) : (
                            <button
                              key={idx}
                              type="button"
                              className="pol-toc-jump-row"
                              onClick={() => {
                                setActivePolBookId(bid);
                                setActivePolBookJump({ bookId: bid, page: entry.page, nonce: Date.now() });
                                document.getElementById('pol-inline-reader')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                            >
                              <span>{entry.title}</span>
                              <em>P.{entry.bookPage ?? entry.page}</em>
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </main>
      )}

      {/* ==================== TAB 4: 政治全科思维导图 ==================== */}
      {tab === 'mindmap' && (
        <main className="pol-view">
          <InteractiveMindMap doc={POLITICS_MINDMAP} />
        </main>
      )}

      {zoomSlide && (
        <div className="zoom-backdrop" role="presentation" onClick={() => setZoomSlide(null)}>
          <div className="zoom-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="zoom-close" onClick={() => setZoomSlide(null)} aria-label="关闭大图">
              ×
            </button>
            <div className="zoom-image-wrap">
              <img src={zoomSlide} alt="高清课件页" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
