import { useEffect, useMemo, useState } from 'react';
import { warmBookReader } from '../components/bookPageCache';
import { openInPageReader } from '../components/BookReader';
import { InteractiveMindMap } from '../components/InteractiveMindMap';
import { MarkdownNoteViewer, type StudyNoteDoc } from '../components/MarkdownNoteViewer';
import { DS_MINDMAP } from '../data/mindmaps';

type SprintSub = 'cn-handbook' | 'ds-mindmap' | 'my-notes' | 'cloud-vault';

interface CnPoint {
  id: string;
  num: number;
  chapter: number;
  chapterTitle: string;
  title: string;
  highFreq: boolean;
  page: number;
  body: string;
}

interface CnHandbookData {
  chapters: Record<string, string>;
  points: CnPoint[];
}

const CN_DONE_KEY = 'kaoyan-408-cn-handbook-done-v1';

let sprintCache: Promise<[CnHandbookData, StudyNoteDoc[]]> | null = null;
function load408SprintData() {
  if (!sprintCache) {
    sprintCache = Promise.all([
      fetch('/study-data/cn-sprint-handbook.json').then((r) => r.json() as Promise<CnHandbookData>),
      fetch('/study-data/four08-notes.json').then((r) => r.json() as Promise<StudyNoteDoc[]>),
    ]);
  }
  return sprintCache;
}

const INPAGE_BOOKS_408 = [
  { bookId: 'cn-sprint', title: '计算机网络冲刺背诵手册（全册 139 页）', tag: '计网冲刺', pages: 139, desc: '全书 139 页高清原版网页直读，支持荧光笔、钢笔、文本框与橡皮擦批注。' },
  { bookId: 'wd-ds', title: '2027 王道《数据结构》高清带书签版（404 页）', tag: '王道教材', pages: 404, desc: '内嵌 476 条原书目录书签，点击章节秒跳，网页直接划重点与记笔记。' },
  { bookId: 'wd-co', title: '2027 王道《计算机组成原理》高清带书签版（340 页）', tag: '王道教材', pages: 340, desc: '内嵌 485 条原书目录书签，支持手机/iPad 极速翻页与批注云同步。' },
  { bookId: 'wd-os', title: '2027 王道《操作系统》高清带书签版（372 页）', tag: '王道教材', pages: 372, desc: '内嵌 435 条原书目录书签，无需跳转网盘，随时网页内打开阅读。' },
  { bookId: 'wd-cn', title: '2027 王道《计算机网络》高清带书签版（316 页）', tag: '王道教材', pages: 316, desc: '内嵌 419 条原书目录书签，配合冲刺背诵手册对照学习。' },
];

export function SprintNotesView() {
  const [sub, setSub] = useState<SprintSub>('cn-handbook');
  const [data, setData] = useState<{ cn: CnHandbookData; notes: StudyNoteDoc[] } | null>(null);

  // CN Handbook state
  const [cnCh, setCnCh] = useState<number>(0);
  const [cnSearch, setCnSearch] = useState('');
  const [onlyHighFreq, setOnlyHighFreq] = useState(false);
  const [openPointId, setOpenPointId] = useState<string | null>(null);
  const [cnDone, setCnDone] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(CN_DONE_KEY);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  // 408 Notes state
  const [noteCat, setNoteCat] = useState('全部');
  const [activeNoteId, setActiveNoteId] = useState('f408-wangdao-os');

  useEffect(() => {
    let alive = true;
    load408SprintData().then(([cn, notes]) => {
      if (alive) setData({ cn, notes });
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleCnDone = (id: string) => {
    setCnDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(CN_DONE_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filteredPoints = useMemo(() => {
    if (!data) return [];
    const q = cnSearch.trim().toLowerCase();
    return data.cn.points.filter((p) => {
      if (cnCh !== 0 && p.chapter !== cnCh) return false;
      if (onlyHighFreq && !p.highFreq) return false;
      if (q && !`${p.num} ${p.title} ${p.body} ${p.chapterTitle}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, cnCh, onlyHighFreq, cnSearch]);

  const noteCategories = useMemo(() => {
    if (!data) return ['全部'];
    return ['全部', ...new Set(data.notes.map((n) => n.category))];
  }, [data]);

  const visibleNotes = useMemo(() => {
    if (!data) return [];
    if (noteCat === '全部') return data.notes;
    return data.notes.filter((n) => n.category === noteCat);
  }, [data, noteCat]);

  const currentNote = useMemo(() => {
    if (!data) return null;
    return data.notes.find((n) => n.id === activeNoteId) || visibleNotes[0] || data.notes[0] || null;
  }, [data, activeNoteId, visibleNotes]);

  if (!data) {
    return (
      <main className="tb-view">
        <div className="empty-state">
          <div>✳</div>
          <h2>正在加载 408 冲刺笔记、计网背诵手册与思维导图…</h2>
        </div>
      </main>
    );
  }

  return (
    <main className="tb-view">
      <div className="lab-filter-bar" role="tablist" aria-label="408 冲刺资料切换">
        <button
          type="button"
          className={`lab-filter-pill ${sub === 'cn-handbook' ? 'active' : ''}`}
          onClick={() => setSub('cn-handbook')}
        >
          <span>计网冲刺背诵手册</span>
          <em>{data.cn.points.length} 考点</em>
        </button>
        <button
          type="button"
          className={`lab-filter-pill ${sub === 'ds-mindmap' ? 'active' : ''}`}
          onClick={() => setSub('ds-mindmap')}
        >
          <span>数据结构全 8 章思维导图</span>
          <em>已补全</em>
        </button>
        <button
          type="button"
          className={`lab-filter-pill ${sub === 'my-notes' ? 'active' : ''}`}
          onClick={() => setSub('my-notes')}
        >
          <span>我的 408 精华笔记库</span>
          <em>{data.notes.length} 篇</em>
        </button>
        <button
          type="button"
          className={`lab-filter-pill ${sub === 'cloud-vault' ? 'active' : ''}`}
          onClick={() => setSub('cloud-vault')}
        >
          <span>📖 网页直读教材书架</span>
          <em>5 本</em>
        </button>
      </div>

      {/* 1. 计算机网络冲刺背诵手册 */}
      {sub === 'cn-handbook' && (
        <section className="pol-view">
          <div className="pol-subbar">
            <div>
              <h3>《计算机网络冲刺背诵手册》全册考点速背</h3>
              <p>已完整提取全书 6 章 {data.cn.points.length} 个核心考点 · 已背诵打卡 {cnDone.size}/{data.cn.points.length}</p>
            </div>
            <button
              type="button"
              className="cloud-pdf-link primary"
              onPointerEnter={() => warmBookReader('cn-sprint', 1)}
              onTouchStart={() => warmBookReader('cn-sprint', 1)}
              onClick={() => openInPageReader('cn-sprint', 1)}
            >
              📖 网页直读原书（可批注）
            </button>
          </div>

          <div className="md-note-controls">
            <label className="mm-search" style={{ maxWidth: '300px' }}>
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={cnSearch}
                onChange={(e) => setCnSearch(e.target.value)}
                placeholder="搜协议、算法、公式或考点号（如 OSPF / TCP / CIDR）…"
              />
            </label>
            <select
              className="cn-ch-select"
              value={cnCh}
              onChange={(e) => setCnCh(Number(e.target.value))}
              aria-label="按章节筛选"
            >
              <option value={0}>全部 6 章 ({data.cn.points.length})</option>
              {Object.entries(data.cn.chapters).map(([k, label]) => (
                <option key={k} value={Number(k)}>{label}</option>
              ))}
            </select>
            <button
              type="button"
              className={`md-filter-btn ${onlyHighFreq ? 'active' : ''}`}
              onClick={() => setOnlyHighFreq((v) => !v)}
            >
              {onlyHighFreq ? '★ 仅看高频必背' : '只看高频考点'}
            </button>
          </div>

          <div className="pol-card-list">
            {filteredPoints.map((pt) => {
              const isOpen = openPointId === pt.id || Boolean(cnSearch.trim());
              const isDone = cnDone.has(pt.id);
              return (
                <article key={pt.id} className={`cn-point-card ${isDone ? 'done' : ''}`}>
                  <div className="cn-point-head" onClick={() => setOpenPointId(isOpen ? null : pt.id)}>
                    <button
                      type="button"
                      className={`mm-check-btn ${isDone ? 'checked' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCnDone(pt.id);
                      }}
                      title="标记已背熟"
                    >
                      {isDone ? '✓' : ''}
                    </button>
                    <div className="cn-point-meta">
                      <div className="md-note-tags">
                        <span className="md-cat-pill">考点 {pt.num}</span>
                        <span className="md-stat-pill">{pt.chapterTitle} · P.{pt.page}</span>
                        {pt.highFreq && <span className="mm-badge highfreq">高频必背</span>}
                      </div>
                      <h4>{pt.title}</h4>
                    </div>
                    <span className="cn-expand-ind">{isOpen ? '收起 ▲' : '展开背诵 ▼'}</span>
                  </div>
                  {isOpen && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                        <button
                          type="button"
                          className="pol-reveal-btn"
                          onPointerEnter={() => warmBookReader('cn-sprint', pt.page || 1)}
                          onTouchStart={() => warmBookReader('cn-sprint', pt.page || 1)}
                          onClick={() => openInPageReader('cn-sprint', pt.page || 1)}
                        >
                          📖 在原书第 {pt.page} 页打开并批注
                        </button>
                      </div>
                      <pre className="pol-ocr-pre" style={{ marginTop: '8px' }}>{pt.body}</pre>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. 数据结构全 8 章思维导图 */}
      {sub === 'ds-mindmap' && <InteractiveMindMap doc={DS_MINDMAP} />}

      {/* 3. 我的 408 精华笔记库 */}
      {sub === 'my-notes' && (
        <section className="notes-split-layout">
          <aside className="notes-sidebar">
            <div className="notes-cat-bar">
              {noteCategories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={noteCat === c ? 'active' : ''}
                  onClick={() => {
                    setNoteCat(c);
                    const first = c === '全部' ? data.notes[0] : data.notes.find((n) => n.category === c);
                    if (first) setActiveNoteId(first.id);
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="notes-list">
              {visibleNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={`notes-list-item ${currentNote?.id === n.id ? 'active' : ''}`}
                  onClick={() => setActiveNoteId(n.id)}
                >
                  <strong>{n.title}</strong>
                  <small>
                    {n.category} · {n.imageCount > 0 ? `${n.imageCount} 图` : `${n.charCount} 字`}
                  </small>
                </button>
              ))}
            </div>
          </aside>

          <div className="notes-main-pane">
            {currentNote && <MarkdownNoteViewer note={currentNote} />}
          </div>
        </section>
      )}

      {/* 4. 网页直读原书书架 */}
      {sub === 'cloud-vault' && (
        <section className="pol-view">
          <div className="pol-books-grid">
            {INPAGE_BOOKS_408.map((bk) => (
              <article key={bk.bookId} className="pol-book-card">
                <span className="md-cat-pill">{bk.tag} · {bk.pages} 页</span>
                <h3 style={{ marginTop: '10px' }}>{bk.title}</h3>
                <p className="pol-book-desc">{bk.desc}</p>
                <button
                  type="button"
                  className="cloud-pdf-link primary"
                  onPointerEnter={() => warmBookReader(bk.bookId, 1)}
                  onTouchStart={() => warmBookReader(bk.bookId, 1)}
                  onFocus={() => warmBookReader(bk.bookId, 1)}
                  onClick={() => openInPageReader(bk.bookId, 1)}
                >
                  📖 直接在网页阅读与批注
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
