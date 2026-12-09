import { useEffect, useMemo, useState } from 'react';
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

interface PoliticsBookItem {
  id: string;
  title: string;
  pages: number;
  sizeMB: number;
  driveKey: string;
  summary: string;
  tocText: string;
}

interface Xiao8SetMeta {
  set: number;
  title: string;
  noteId: string | null;
  singleKey: string;
  multiKey: string | null;
}

interface PoliticsBooksData {
  books: PoliticsBookItem[];
  xiao8Sets: Xiao8SetMeta[];
}

interface DriveLinksMap {
  rootUrl?: string;
  files: Record<string, string>;
}

let cachePromise: Promise<[XiaosiData, StudyNoteDoc[], PoliticsBooksData, Xiao8OcrDeck[], DriveLinksMap]> | null = null;
function loadPoliticsData() {
  if (!cachePromise) {
    cachePromise = Promise.all([
      fetch('/study-data/xiaosi.json').then((r) => r.json() as Promise<XiaosiData>),
      fetch('/study-data/politics-notes.json').then((r) => r.json() as Promise<StudyNoteDoc[]>),
      fetch('/study-data/politics-books.json').then((r) => r.json() as Promise<PoliticsBooksData>),
      fetch('/study-data/xiao8-ocr.json')
        .then((r) => (r.ok ? (r.json() as Promise<Xiao8OcrDeck[]>) : []))
        .catch(() => [] as Xiao8OcrDeck[]),
      fetch('/study-data/drive-links.json')
        .then((r) => (r.ok ? (r.json() as Promise<DriveLinksMap>) : { files: {} }))
        .catch(() => ({ files: {} })),
    ]);
  }
  return cachePromise;
}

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
  const [expandedBookToc, setExpandedBookToc] = useState<Record<string, boolean>>({});
  const [data, setData] = useState<{
    xiaosi: XiaosiData;
    notes: StudyNoteDoc[];
    books: PoliticsBooksData;
    xiao8Ocr: Xiao8OcrDeck[];
    drive: DriveLinksMap;
  } | null>(null);

  useEffect(() => {
    if (activeSubTab) setTab(activeSubTab);
  }, [activeSubTab]);

  useEffect(() => {
    let alive = true;
    loadPoliticsData().then(([xiaosi, notes, books, xiao8Ocr, drive]) => {
      if (alive) setData({ xiaosi, notes, books, xiao8Ocr, drive });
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

  const driveLink = (key?: string | null) => (key ? data.drive.files[key] : undefined);

  const renderXiaosiCards = (items: XiaosiSection[], pdfKey: string, heading: string) => (
    <div className="pol-cards-wrap">
      <div className="pol-subbar">
        <div>
          <h3>{heading}</h3>
          <p>支持一键遮罩背诵自测；点击单张卡片随时翻看答题素材。</p>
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
          {driveLink(pdfKey) && (
            <a href={driveLink(pdfKey)} target="_blank" rel="noreferrer" className="cloud-pdf-link">
              ☁️ 打开原件 PDF ↗
            </a>
          )}
        </div>
      </div>

      <div className="pol-card-list">
        {items.map((item) => {
          const masked = reciteMask && !revealedIds.has(item.id);
          const lines = item.body.split('\n').filter(Boolean);
          return (
            <article key={item.id} className="pol-recite-card">
              <div className="pol-recite-head">
                <h4>{item.title}</h4>
                {reciteMask && (
                  <button type="button" className="pol-reveal-btn" onClick={() => toggleReveal(item.id)}>
                    {masked ? '点击显示答案' : '重新遮住'}
                  </button>
                )}
              </div>
              <div className={`pol-recite-body ${masked ? 'masked' : ''}`}>
                {lines.map((ln, idx) => {
                  const isQ = /^(（\d+）|\(\d+\)|原理\s*\d+|一、|二、|三、)/.test(ln);
                  const isKey = /^(关键词|考什么|适用范围|背诵口诀)/.test(ln);
                  return (
                    <p
                      key={idx}
                      className={isQ ? 'pol-line-q' : isKey ? 'pol-line-key' : 'pol-line-text'}
                    >
                      {ln}
                    </p>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );

  const renderSlideDeck = (slides: string[], title: string, pdfKey: string) => {
    const safeIdx = Math.min(slideIdx, Math.max(0, slides.length - 1));
    return (
      <div className="pol-slides-wrap">
        <div className="pol-subbar">
          <div>
            <h3>{title}（共 {slides.length} 页）</h3>
            <p>已高清转为手机/iPad 极速加载课件，点击图片可放大查看手写批注。</p>
          </div>
          <div className="pol-subbar-actions">
            {driveLink(pdfKey) && (
              <a href={driveLink(pdfKey)} target="_blank" rel="noreferrer" className="cloud-pdf-link">
                ☁️ 打开原件 PDF ↗
              </a>
            )}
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
          <div className="eyebrow">2027 KAOYAN POLITICS · 大牙肖四带背 · 肖八 1–8 套 · 肖秀荣/徐涛背诵库</div>
          <h1>考研政治冲刺与大牙带背工作台</h1>
          <p>
            集中收纳肖四大牙分析题带背（按套卷 / 按板块 / 手写课件 / 新思想）、肖八 1–8 套单多选课件与个人刷题笔记、
            肖秀荣 & 徐涛核心背诵手册原件直达，以及联网补全的政治五科全景思维导图。
          </p>
        </div>
        <div className="hero-stats">
          <span><b>5</b> 份肖四大牙资料</span>
          <i>·</i>
          <span><b>8</b> 套肖八全集</span>
          <i>·</i>
          <span><b>3</b> 本冲刺背诵手册</span>
          <i>·</i>
          <span><b>5</b> 科全景思维导图</span>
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
              '肖四资料/27肖四马原分析题大牙带背（按套卷整理版）.pdf',
              '27 肖四马原分析题 · 大牙带背（按 1–4 套卷整理）'
            )}
          {xiaosiSub === 'mayuan-topic' &&
            renderXiaosiCards(
              data.xiaosi.mayuanByTopic,
              '肖四资料/27肖四马原分析题大牙带背（按知识板块整理）.pdf',
              '27 肖四马原分析题 · 大牙带背（唯物论/辩证法/认识论/唯物史观板块）'
            )}
          {xiaosiSub === 'xinsixiang' &&
            renderXiaosiCards(
              data.xiaosi.xinsixiang,
              '肖四资料/27肖四新思想分析题带背+（无笔记）.pdf',
              '27 肖四新思想分析题带背（关键词 + 答题素材）'
            )}
          {xiaosiSub === 'hw-slides' &&
            renderSlideDeck(
              data.xiaosi.handwrittenSlides,
              '27 考研肖四马原分析题带背 · 手写课件',
              '肖四资料/27考研肖四马原分析题带背（手写课件）.pdf'
            )}
          {xiaosiSub === 'note-slides' &&
            renderSlideDeck(
              data.xiaosi.annotatedSlides,
              '27 肖四新思想分析题带背 · 有笔记版课件',
              '肖四资料/27肖四新思想分析题带背（有笔记）.pdf'
            )}
          {xiaosiSub === 'my-daibei' && myDaibeiNote && (
            <MarkdownNoteViewer
              note={myDaibeiNote}
              driveUrl={driveLink('研计划/政治/肖带背/材料题.md')}
            />
          )}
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
                {driveLink(currentSetMeta.singleKey) && (
                  <a href={driveLink(currentSetMeta.singleKey)} target="_blank" rel="noreferrer" className="cloud-pdf-link">
                    ☁️ {currentSetMeta.set === 8 ? '单多选原件 PDF' : '单选原件 PDF'} ↗
                  </a>
                )}
                {driveLink(currentSetMeta.multiKey) && (
                  <a href={driveLink(currentSetMeta.multiKey)} target="_blank" rel="noreferrer" className="cloud-pdf-link">
                    ☁️ 多选原件 PDF ↗
                  </a>
                )}
              </div>
            </div>
          )}

          {xiao8Kind === 'notes' && currentSetNote ? (
            <MarkdownNoteViewer
              note={currentSetNote}
              driveUrl={driveLink(`研计划/${currentSetNote.sourceRel}`)}
            />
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
                      </div>
                      <pre className="pol-ocr-pre">{p.txt}</pre>
                    </article>
                  ))}
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p>该套课件文字正在整理，可直接点击上方「☁️ 原件 PDF」在 Google Drive 云端高清查阅。</p>
            </div>
          )}
        </main>
      )}

      {/* ==================== TAB 3: 政治背诵手册与原件库 ==================== */}
      {tab === 'books' && (
        <main className="pol-view">
          <div className="pol-books-grid">
            {data.books.books.map((bk) => {
              const url = driveLink(bk.driveKey);
              const tocOpen = Boolean(expandedBookToc[bk.id]);
              return (
                <article key={bk.id} className="pol-book-card">
                  <div className="pol-book-top">
                    <span className="md-cat-pill">{bk.pages} 页 · {bk.sizeMB} MB</span>
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer" className="cloud-pdf-link">
                        ☁️ Google Drive 打开全书 PDF ↗
                      </a>
                    ) : (
                      <span className="md-stat-pill">Google Drive 同步中…</span>
                    )}
                  </div>
                  <h3>{bk.title}</h3>
                  <p className="pol-book-desc">{bk.summary}</p>
                  <button
                    type="button"
                    className="md-filter-btn"
                    onClick={() => setExpandedBookToc((prev) => ({ ...prev, [bk.id]: !prev[bk.id] }))}
                  >
                    {tocOpen ? '收起全书目录 ▲' : '展开全书目录速查 ▼'}
                  </button>
                  {tocOpen && <pre className="pol-ocr-pre" style={{ marginTop: '12px' }}>{bk.tocText}</pre>}
                </article>
              );
            })}
          </div>

          {data.drive.rootUrl && (
            <div className="cloud-vault-banner">
              <div>
                <strong>☁️ Google Drive 全量原件备份库已连通</strong>
                <p>所有大体积 PDF（肖秀荣上下册、27 徐涛核心背诵笔记、肖八 15 份课件、肖四 5 份资料）均已无损备份至你的个人 Google Drive。</p>
              </div>
              <a href={data.drive.rootUrl} target="_blank" rel="noreferrer" className="cloud-pdf-link primary">
                打开 Google Drive 备份根目录 ↗
              </a>
            </div>
          )}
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
