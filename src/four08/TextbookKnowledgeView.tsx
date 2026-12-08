import { useEffect, useMemo, useState } from 'react';
import { figureNotes } from '../knowledge';
import type { Question } from '../types';
import { CHAPTER_META, inferQuestionChapter } from './chapterMeta';

interface OutlineTopic {
  title: string;
  page: number;
}

interface OutlineSection {
  title: string;
  page: number;
  topics: OutlineTopic[];
}

interface OutlineChapter {
  chapter: number;
  title: string;
  page: number;
  sections: OutlineSection[];
}

interface TextbookBook {
  subjectKey: string;
  subject: string;
  filename: string;
  pageCount: number;
  chapters: OutlineChapter[];
}

interface TextbookKnowledgeViewProps {
  questions: Question[];
  mastered: Set<string>;
  initialSubjectKey?: string;
  focusChapter?: number | null;
  onPracticeChapter: (subject: string, chapter: number, chapterTitle: string) => void;
  onOpenLab: (demoId: string) => void;
  onZoomFigure: (file: string) => void;
}

const asset = (file: string) => `/assets/${encodeURIComponent(file)}`;

let outlinePromise: Promise<TextbookBook[]> | null = null;
function loadTextbookOutline(): Promise<TextbookBook[]> {
  if (!outlinePromise) {
    outlinePromise = fetch('/408/textbook-outline.json').then((r) => {
      if (!r.ok) throw new Error('加载 2027 王道教材目录失败');
      return r.json() as Promise<TextbookBook[]>;
    });
  }
  return outlinePromise;
}

export function TextbookKnowledgeView({
  questions,
  mastered,
  initialSubjectKey,
  focusChapter,
  onPracticeChapter,
  onOpenLab,
  onZoomFigure,
}: TextbookKnowledgeViewProps) {
  const [books, setBooks] = useState<TextbookBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeKey, setActiveKey] = useState(initialSubjectKey || 'ds');
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (initialSubjectKey) {
      setActiveKey(initialSubjectKey);
      setSearch('');
      if (focusChapter) {
        const chKey = `${initialSubjectKey}-${focusChapter}`;
        setExpandedChapters((prev) => ({ ...prev, [chKey]: true }));
        window.setTimeout(() => {
          document.getElementById(`tb-ch-${chKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
    }
  }, [initialSubjectKey, focusChapter]);

  useEffect(() => {
    let alive = true;
    loadTextbookOutline()
      .then((data) => {
        if (!alive) return;
        setBooks(data);
        setLoading(false);
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Build question index by subjectKey + chapter
  const chapterStats = useMemo(() => {
    const map = new Map<string, { total: number; mastered: number; years: number[] }>();
    for (const q of questions) {
      const ch = inferQuestionChapter(q);
      if (!ch) continue;
      const key = `${q.subjectKey}-${ch}`;
      let entry = map.get(key);
      if (!entry) {
        entry = { total: 0, mastered: 0, years: [] };
        map.set(key, entry);
      }
      entry.total += 1;
      if (mastered.has(q.id)) entry.mastered += 1;
      if (!entry.years.includes(q.year)) entry.years.push(q.year);
    }
    return map;
  }, [questions, mastered]);

  const subjectStats = useMemo(() => {
    const map = new Map<string, { total: number; mastered: number }>();
    for (const q of questions) {
      const entry = map.get(q.subjectKey) || { total: 0, mastered: 0 };
      entry.total += 1;
      if (mastered.has(q.id)) entry.mastered += 1;
      map.set(q.subjectKey, entry);
    }
    return map;
  }, [questions, mastered]);

  const activeBook = books.find((b) => b.subjectKey === activeKey) || books[0] || null;

  const visibleChapters = useMemo(() => {
    if (!activeBook) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeBook.chapters;
    return activeBook.chapters.filter((ch) => {
      const meta = CHAPTER_META[`${activeBook.subjectKey}-${ch.chapter}`];
      const hay = [
        ch.title,
        meta?.focus || '',
        meta?.pitfall || '',
        ...ch.sections.map((s) => `${s.title} ${s.topics.map((t) => t.title).join(' ')}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeBook, search]);

  const toggleChapter = (key: string) => {
    setExpandedChapters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return (
      <main className="tb-view">
        <div className="empty-state">
          <div>✳</div>
          <h2>正在读取 2027 王道四本教材知识体系…</h2>
        </div>
      </main>
    );
  }

  return (
    <main className="tb-view">
      <div className="tb-hero">
        <div>
          <span className="section-kicker">2027 WANGDAO 408 TEXTBOOKS · BOOK/ PDF KNOWLEDGE HUB</span>
          <h1>2027 王道教材考纲知识库</h1>
          <p>
            完整提取 <code>book/</code> 下四本 2027 王道 408 高清教材的全部 26 章目录与 PDF 精准页码，
            串联历年 200 道真题、高频易错点、55 张原书图解与 28 讲交互动画。
          </p>
        </div>
      </div>

      {/* 4 Books Selector Cards */}
      <div className="tb-book-grid">
        {books.map((b) => {
          const st = subjectStats.get(b.subjectKey) || { total: 0, mastered: 0 };
          const pct = st.total > 0 ? Math.round((st.mastered / st.total) * 100) : 0;
          const isSelected = activeBook?.subjectKey === b.subjectKey;
          return (
            <button
              key={b.subjectKey}
              type="button"
              className={`tb-book-card ${isSelected ? 'active' : ''}`}
              onClick={() => {
                setActiveKey(b.subjectKey);
                setSearch('');
              }}
            >
              <div className="tb-book-top">
                <span className="tb-book-code">{b.subjectKey.toUpperCase()}</span>
                <span className="tb-book-pages">{b.pageCount} 页 · {b.chapters.length} 章</span>
              </div>
              <strong>{b.subject}</strong>
              <div className="tb-book-meta">
                <span>真题 {st.total} 道</span>
                <span>已掌握 {st.mastered} ({pct}%)</span>
              </div>
              <div className="tb-mini-bar">
                <span style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      {activeBook && (
        <>
          <div className="tb-toolbar">
            <div className="tb-source-pill">
              <strong>教材源文件：</strong>
              <span>{activeBook.filename}</span>
            </div>
            <label className="tb-search-box">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`在《${activeBook.subject}》中搜考点、算法或小节…`}
              />
            </label>
          </div>

          <div className="tb-chapter-list">
            {visibleChapters.map((ch) => {
              const chKey = `${activeBook.subjectKey}-${ch.chapter}`;
              const meta = CHAPTER_META[chKey];
              const stat = chapterStats.get(chKey) || { total: 0, mastered: 0, years: [] };
              const isOpen = Boolean(expandedChapters[chKey]) || Boolean(search.trim());
              const pct = stat.total > 0 ? Math.round((stat.mastered / stat.total) * 100) : 0;

              return (
                <article key={chKey} id={`tb-ch-${chKey}`} className="tb-chapter-card">
                  <div className="tb-chapter-head">
                    <div className="tb-chapter-title-wrap">
                      <div className="tb-chapter-badges">
                        <span className="tb-page-badge">PDF P.{ch.page}</span>
                        <span className="tb-sec-badge">{ch.sections.length} 个核心小节</span>
                        {stat.total > 0 && (
                          <span className="tb-q-badge">
                            真题 {stat.total} 道 · 已掌握 {stat.mastered}/{stat.total} ({pct}%)
                          </span>
                        )}
                      </div>
                      <h2>{ch.title}</h2>
                    </div>

                    <div className="tb-chapter-actions">
                      {stat.total > 0 && (
                        <button
                          type="button"
                          className="tb-practice-btn"
                          onClick={() => onPracticeChapter(activeBook.subject, ch.chapter, ch.title)}
                        >
                          刷本章真题 ({stat.total}) →
                        </button>
                      )}
                      <button
                        type="button"
                        className="tb-expand-btn"
                        onClick={() => toggleChapter(chKey)}
                        aria-expanded={isOpen}
                      >
                        {isOpen ? '收起目录 ▲' : '展开小节目录 ▼'}
                      </button>
                    </div>
                  </div>

                  {meta && (
                    <div className="tb-meta-grid">
                      <div className="tb-meta-box focus">
                        <b>2027 考纲核心考点</b>
                        <p>{meta.focus}</p>
                      </div>
                      <div className="tb-meta-box pitfall">
                        <b>命题避坑提醒</b>
                        <p>{meta.pitfall}</p>
                      </div>
                    </div>
                  )}

                  {(meta?.labs?.length || meta?.figures?.length) && (
                    <div className="tb-links-row">
                      {meta.labs?.map((lab) => (
                        <button
                          key={lab.id}
                          type="button"
                          className="tb-chip lab"
                          onClick={() => onOpenLab(lab.id)}
                        >
                          ▶ 动画演示：{lab.title}
                        </button>
                      ))}
                      {meta.figures?.map((fig) => {
                        const note = figureNotes[fig];
                        if (!note) return null;
                        return (
                          <button
                            key={fig}
                            type="button"
                            className="tb-chip fig"
                            onClick={() => onZoomFigure(fig)}
                          >
                            🖼 教材图解：{note.title.split('：')[0]}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isOpen && (
                    <div className="tb-sections-body">
                      {ch.sections.map((sec, sIdx) => (
                        <div key={sIdx} className="tb-section-item">
                          <div className="tb-section-row">
                            <strong>{sec.title}</strong>
                            {sec.page > 0 && <span>PDF P.{sec.page}</span>}
                          </div>
                          {sec.topics.length > 0 && (
                            <ul className="tb-topic-list">
                              {sec.topics.map((t, tIdx) => (
                                <li key={tIdx}>
                                  <span>{t.title}</span>
                                  {t.page > 0 && <em>P.{t.page}</em>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}

                      {meta?.figures && meta.figures.length > 0 && (
                        <div className="tb-fig-strip">
                          {meta.figures.map((fig) => {
                            const note = figureNotes[fig];
                            if (!note) return null;
                            return (
                              <button
                                key={fig}
                                type="button"
                                className="tb-fig-thumb"
                                onClick={() => onZoomFigure(fig)}
                              >
                                <img src={asset(fig)} alt={note.title} loading="lazy" decoding="async" />
                                <span>{note.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
