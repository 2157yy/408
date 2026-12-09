import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Eye, EyeOff, ExternalLink, Search } from 'lucide-react';

interface SprintEssay {
  id: string;
  group: 'partA' | 'partB' | 'sentences';
  num: string;
  title: string;
  pageRange: string;
  chartImage: string | null;
  directions: string;
  analysis: string;
  vocab: string;
  modelEssay: string;
  translation: string;
  expressions: string;
  fullText: string;
}

interface DriveLinksMap {
  files: Record<string, string>;
}

const DONE_KEY = 'kaoyan-eng-essays20-done-v1';

let essaysPromise: Promise<[SprintEssay[], DriveLinksMap]> | null = null;
function loadEssays20() {
  if (!essaysPromise) {
    essaysPromise = Promise.all([
      fetch('/study-data/english-essays-20.json').then((r) => r.json() as Promise<SprintEssay[]>),
      fetch('/study-data/drive-links.json')
        .then((r) => (r.ok ? (r.json() as Promise<DriveLinksMap>) : { files: {} }))
        .catch(() => ({ files: {} })),
    ]);
  }
  return essaysPromise;
}

export function EssaysView({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<SprintEssay[]>([]);
  const [driveUrl, setDriveUrl] = useState<string | undefined>(undefined);
  const [group, setGroup] = useState<'partA' | 'partB' | 'sentences'>('partA');
  const [selectedId, setSelectedId] = useState('a-01');
  const [search, setSearch] = useState('');
  const [hideModel, setHideModel] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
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
    loadEssays20().then(([list, drive]) => {
      if (!alive) return;
      setItems(list);
      setDriveUrl(drive.files['英语冲刺/27石+作文冲刺背诵20篇(英二).pdf']);
    });
    return () => {
      alive = false;
    };
  }, []);

  const visibleList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (!q && it.group !== group) return false;
      if (q) {
        return `${it.title} ${it.modelEssay} ${it.translation} ${it.fullText}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [items, group, search]);

  const active = useMemo(
    () => items.find((i) => i.id === selectedId) || visibleList[0] || items[0] || null,
    [items, selectedId, visibleList]
  );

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

  if (!items.length) {
    return (
      <div className="app-container" style={{ textAlign: 'center', paddingTop: '70px', color: 'var(--ink-muted)' }}>
        正在加载《27 石雷鹏作文冲刺背诵 20 篇（英语二）》…
      </div>
    );
  }

  return (
    <div className="app-container">
      <header className="subpage-header">
        <div className="subpage-title-group">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <div>
            <h1 className="subpage-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BookOpen size={22} color="var(--navy)" />
              27 石雷鹏 · 英二作文冲刺背诵 20 篇
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>
              10 篇小作文 + 10 篇大作文（含原书图表）+ 必背功能句 · 已背诵打卡 {doneIds.size}/{items.length}
            </div>
          </div>
        </div>
        {driveUrl && (
          <a href={driveUrl} target="_blank" rel="noreferrer" className="icon-btn primary" style={{ textDecoration: 'none' }}>
            <ExternalLink size={14} /> 云端查看原书 PDF
          </a>
        )}
      </header>

      <div className="filter-bar" style={{ marginBottom: '14px' }}>
        <button
          type="button"
          className={`filter-pill ${group === 'partA' ? 'active' : ''}`}
          onClick={() => {
            setGroup('partA');
            setSearch('');
            setSelectedId('a-01');
          }}
        >
          ✉️ 小作文 10 篇 (Part A)
        </button>
        <button
          type="button"
          className={`filter-pill ${group === 'partB' ? 'active' : ''}`}
          onClick={() => {
            setGroup('partB');
            setSearch('');
            setSelectedId('b-01');
          }}
        >
          📊 大作文 10 篇 (Part B)
        </button>
        <button
          type="button"
          className={`filter-pill ${group === 'sentences' ? 'active' : ''}`}
          onClick={() => {
            setGroup('sentences');
            setSearch('');
            setSelectedId('fn-a');
          }}
        >
          ✨ 必背功能句 & 新大纲样题
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Search size={14} color="var(--ink-muted)" />
          <input
            type="search"
            className="search-input"
            style={{ width: '210px' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜话题、功能句或英文表达…"
          />
        </div>
      </div>

      <div className="essay-studio-layout">
        <aside className="essay-menu">
          {visibleList.map((it) => {
            const done = doneIds.has(it.id);
            return (
              <button
                key={it.id}
                type="button"
                className={`essay-menu-item ${active?.id === it.id ? 'active' : ''} ${done ? 'done' : ''}`}
                onClick={() => {
                  setSelectedId(it.id);
                  setShowRaw(false);
                }}
              >
                <span className="essay-num">{it.num}</span>
                <span className="essay-title-text">{it.title}</span>
                {done && <CheckCircle2 size={14} color="var(--emerald)" />}
              </button>
            );
          })}
        </aside>

        {active && (
          <section className="notebook-card essay-reader-card">
            <div className="essay-reader-head">
              <div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '6px' }}>
                  <span className="section-cn-tag">
                    {active.group === 'partA' ? '小作文 Part A' : active.group === 'partB' ? '大作文 Part B' : '功能句与样题'}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>{active.pageRange}</span>
                </div>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-serif-cn)', fontSize: '21px', color: 'var(--navy)' }}>
                  Topic {active.num} · {active.title}
                </h2>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {active.modelEssay && (
                  <button type="button" className="icon-btn" onClick={() => setHideModel((v) => !v)}>
                    {hideModel ? <Eye size={14} /> : <EyeOff size={14} />}
                    {hideModel ? '显示英文范文' : '遮住英文看译文背诵'}
                  </button>
                )}
                <button
                  type="button"
                  className={`icon-btn ${doneIds.has(active.id) ? 'primary' : ''}`}
                  onClick={() => toggleDone(active.id)}
                >
                  <CheckCircle2 size={14} />
                  {doneIds.has(active.id) ? '已背熟' : '标记已背'}
                </button>
              </div>
            </div>

            {active.chartImage && (
              <div className="essay-chart-box">
                <img src={active.chartImage} alt={active.title} loading="lazy" decoding="async" />
              </div>
            )}

            {active.group === 'sentences' || showRaw ? (
              <div className="essay-block">
                <h3>完整背诵内容</h3>
                <pre className="essay-pre">{active.fullText}</pre>
              </div>
            ) : (
              <>
                {active.directions && (
                  <div className="essay-block muted">
                    <h3>📌 Directions（审题要求）</h3>
                    <pre className="essay-pre en">{active.directions}</pre>
                  </div>
                )}

                {active.modelEssay && (
                  <div className="essay-block model">
                    <h3>✍️ 参考范文（石雷鹏核心背诵版）</h3>
                    {hideModel ? (
                      <div className="essay-mask-hint" onClick={() => setHideModel(false)}>
                        英文范文已遮罩 —— 请先对照下方中文译文口头/默写回译，点击此处揭晓英文原文
                      </div>
                    ) : (
                      <pre className="essay-pre en">{active.modelEssay}</pre>
                    )}
                  </div>
                )}

                {active.translation && (
                  <div className="essay-block">
                    <h3>🇨🇳 参考译文（中译英回译训练）</h3>
                    <pre className="essay-pre">{active.translation}</pre>
                  </div>
                )}

                {active.vocab && (
                  <div className="essay-block">
                    <h3>📖 词汇预习与核心表达</h3>
                    <pre className="essay-pre">{active.vocab}</pre>
                  </div>
                )}

                {active.expressions && (
                  <div className="essay-block">
                    <h3>💡 话题拓展表达积累</h3>
                    <pre className="essay-pre">{active.expressions}</pre>
                  </div>
                )}

                <div style={{ marginTop: '14px', textAlign: 'right' }}>
                  <button type="button" className="icon-btn" onClick={() => setShowRaw(true)}>
                    查看完整未分段原文（含审题构思）
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
