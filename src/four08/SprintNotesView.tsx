import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cloudSync } from '../cloudSync';
import { warmBookReader } from '../components/bookPageCache';
import { openInPageReader } from '../components/BookReader';
import { InteractiveMindMap } from '../components/InteractiveMindMap';
import { MarkdownNoteViewer, type StudyNoteDoc } from '../components/MarkdownNoteViewer';
import { ObsidianNoteEditor, type EditorViewMode } from '../components/ObsidianNoteEditor';
import { DS_MINDMAP } from '../data/mindmaps';
import {
  countImagesInMarkdown,
  createBlankNote,
  deleteUserNoteCloud,
  formatShortTime,
  loadLocalUserNotes,
  promoteLocalImagesInContent,
  saveLocalUserNotes,
  saveUserNoteCloud,
  sortNotes,
  syncAndMergeUserNotes,
  type UserNote,
} from '../utils/noteStorage';

type SprintSub = 'algo-handbook' | 'cn-handbook' | 'ds-mindmap' | 'my-notes' | 'cloud-vault';

interface AlgoItem {
  id: string;
  chapter: number;
  kind: 'method' | 'exercise' | 'exam' | 'mindmap';
  highFreq: boolean;
  title: string;
  page: number;
  answerPage?: number;
  summary: string;
}

interface AlgoHandbookData {
  bookId: string;
  title: string;
  pages: number;
  chapters: Record<string, string>;
  items: AlgoItem[];
}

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
const ALGO_DONE_KEY = 'kaoyan-408-algo-yixiu-done-v1';

let sprintCache: Promise<[CnHandbookData, StudyNoteDoc[], AlgoHandbookData]> | null = null;
function load408SprintData() {
  if (!sprintCache) {
    sprintCache = Promise.all([
      fetch('/study-data/cn-sprint-handbook.json').then((r) => r.json() as Promise<CnHandbookData>),
      fetch('/study-data/four08-notes.json').then((r) => r.json() as Promise<StudyNoteDoc[]>),
      fetch('/study-data/algo-yixiu-handbook.json').then((r) => r.json() as Promise<AlgoHandbookData>),
    ]);
  }
  return sprintCache;
}

const INPAGE_BOOKS_408 = [
  { bookId: 'algo-yixiu', title: '408 算法题讲义（新版，P1–P4 直播 · 一休老师，266 页）', tag: '算法大题', pages: 266, desc: '内嵌 254 条章节/习题/真题直达书签，含 2009–2026 全真题精讲与复习思维导图，网页直接划重点与批注。' },
  { bookId: 'cn-sprint', title: '计算机网络冲刺背诵手册（全册 139 页）', tag: '计网冲刺', pages: 139, desc: '全书 139 页高清原版网页直读，支持荧光笔、钢笔、文本框与橡皮擦批注。' },
  { bookId: 'wd-ds', title: '2027 王道《数据结构》高清带书签版（404 页）', tag: '王道教材', pages: 404, desc: '内嵌 476 条原书目录书签，点击章节秒跳，网页直接划重点与记笔记。' },
  { bookId: 'wd-co', title: '2027 王道《计算机组成原理》高清带书签版（340 页）', tag: '王道教材', pages: 340, desc: '内嵌 485 条原书目录书签，支持手机/iPad 极速翻页与批注云同步。' },
  { bookId: 'wd-os', title: '2027 王道《操作系统》高清带书签版（372 页）', tag: '王道教材', pages: 372, desc: '内嵌 435 条原书目录书签，无需跳转网盘，随时网页内打开阅读。' },
  { bookId: 'wd-cn', title: '2027 王道《计算机网络》高清带书签版（316 页）', tag: '王道教材', pages: 316, desc: '内嵌 419 条原书目录书签，配合冲刺背诵手册对照学习。' },
];

export function SprintNotesView({ initialSub = 'algo-handbook' }: { initialSub?: SprintSub } = {}) {
  const [sub, setSub] = useState<SprintSub>(initialSub);
  const [data, setData] = useState<{ cn: CnHandbookData; notes: StudyNoteDoc[]; algo: AlgoHandbookData } | null>(null);

  useEffect(() => {
    setSub(initialSub);
  }, [initialSub]);

  // Algo Handbook state
  const [algoCh, setAlgoCh] = useState<number>(0);
  const [algoKind, setAlgoKind] = useState<'all' | 'method' | 'exam' | 'exercise'>('all');
  const [algoSearch, setAlgoSearch] = useState('');
  const [algoDone, setAlgoDone] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(ALGO_DONE_KEY);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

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

  // 408 Notes state (built-in + personal Obsidian vault)
  const [noteCat, setNoteCat] = useState('全部');
  const [noteSearch, setNoteSearch] = useState('');
  const [userNotes, setUserNotes] = useState<UserNote[]>(() => loadLocalUserNotes('408'));
  const [activeNoteId, setActiveNoteId] = useState<string>(() => {
    const initialUser = loadLocalUserNotes('408');
    return initialUser[0]?.id || 'f408-wangdao-os';
  });
  const [editorInitialMode, setEditorInitialMode] = useState<EditorViewMode>('read');
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => Boolean(cloudSync.user));
  const [noteSaveStatus, setNoteSaveStatus] = useState<'saved' | 'saving' | 'local' | 'error'>(() =>
    cloudSync.user ? 'saved' : 'local'
  );
  const saveTimerRef = useRef<number | null>(null);
  const pendingNoteRef = useRef<UserNote | null>(null);

  useEffect(() => {
    const syncAuth = () => {
      const signedIn = Boolean(cloudSync.user);
      setIsLoggedIn(signedIn);
      if (!signedIn) {
        setNoteSaveStatus('local');
      }
    };
    syncAuth();
    return cloudSync.subscribe(syncAuth);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    let alive = true;
    setNoteSaveStatus('saving');
    syncAndMergeUserNotes('408').then((res) => {
      if (!alive) return;
      setUserNotes(res.notes);
      setNoteSaveStatus('saved');
    });
    return () => {
      alive = false;
    };
  }, [isLoggedIn]);

  const flushPendingSave = useCallback((keepalive = false) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const toSave = pendingNoteRef.current;
    pendingNoteRef.current = null;
    if (toSave && cloudSync.user) {
      void saveUserNoteCloud(toSave, { keepalive });
    }
  }, []);

  // Flush debounced cloud save on unmount or tab background/close
  useEffect(() => {
    const onPageHide = () => flushPendingSave(true);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSave(true);
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPendingSave(true);
    };
  }, [flushPendingSave]);

  const selectNote = useCallback(
    (nextId: string) => {
      flushPendingSave(false);
      setActiveNoteId(nextId);
    },
    [flushPendingSave]
  );

  const handleUpdateUserNote = useCallback(
    (updated: UserNote) => {
      setUserNotes((prev) => {
        const next = prev.map((n) => (n.id === updated.id ? updated : n)).sort(sortNotes);
        saveLocalUserNotes(next, '408');
        return next;
      });
      if (!isLoggedIn) {
        setNoteSaveStatus('local');
        return;
      }
      pendingNoteRef.current = updated;
      setNoteSaveStatus('saving');
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        const toSave = pendingNoteRef.current;
        pendingNoteRef.current = null;
        saveTimerRef.current = null;
        if (!toSave) return;
        saveUserNoteCloud(toSave).then((res) => {
          setNoteSaveStatus(res.ok ? 'saved' : 'error');
        });
      }, 750);
    },
    [isLoggedIn]
  );

  const handleSaveUserNoteNow = useCallback(
    async (current: UserNote): Promise<{ ok: boolean; cloud: boolean; message: string }> => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingNoteRef.current = null;

      let noteToSave: UserNote = {
        ...current,
        updatedAt: new Date().toISOString(),
      };

      setUserNotes((prev) => {
        const exists = prev.some((n) => n.id === noteToSave.id);
        const next = (exists ? prev.map((n) => (n.id === noteToSave.id ? noteToSave : n)) : [noteToSave, ...prev]).sort(sortNotes);
        saveLocalUserNotes(next, '408');
        return next;
      });

      if (!cloudSync.user) {
        setNoteSaveStatus('local');
        return {
          ok: true,
          cloud: false,
          message: '✓ 已保存到本机浏览器（登录左下角账号后可自动手机↔电脑云端同步）',
        };
      }

      setNoteSaveStatus('saving');
      const promoted = await promoteLocalImagesInContent(noteToSave.content);
      if (promoted.uploadedCount > 0) {
        noteToSave = { ...noteToSave, content: promoted.content };
      }

      const res = await saveUserNoteCloud(noteToSave);
      if (res.ok) {
        setUserNotes((prev) => {
          const next = prev.map((n) => (n.id === res.note.id ? res.note : n)).sort(sortNotes);
          saveLocalUserNotes(next, '408');
          return next;
        });
        setNoteSaveStatus('saved');
        return {
          ok: true,
          cloud: true,
          message:
            promoted.uploadedCount > 0
              ? `✓ 已保存到云端（含 ${promoted.uploadedCount} 张本地图片已上传同步）`
              : '✓ 已保存到云端（手机 / iPad / 电脑多端同步）',
        };
      }

      setNoteSaveStatus('error');
      return {
        ok: false,
        cloud: false,
        message: `⚠ 云端同步失败（${res.error}），内容已安全保存在本机`,
      };
    },
    []
  );

  const handleCreateUserNote = useCallback(
    (preset?: Partial<UserNote>) => {
      flushPendingSave(false);
      const fresh = createBlankNote({ subject: '408', ...preset });
      setUserNotes((prev) => {
        const next = [fresh, ...prev].sort(sortNotes);
        saveLocalUserNotes(next, '408');
        return next;
      });
      setNoteCat('全部');
      setNoteSearch('');
      setActiveNoteId(fresh.id);
      setEditorInitialMode(typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'split' : 'edit');
      if (isLoggedIn) {
        setNoteSaveStatus('saving');
        saveUserNoteCloud(fresh).then((res) => {
          setNoteSaveStatus(res.ok ? 'saved' : 'error');
        });
      } else {
        setNoteSaveStatus('local');
      }
    },
    [flushPendingSave, isLoggedIn]
  );

  const handleDeleteUserNote = useCallback(
    (id: string) => {
      if (saveTimerRef.current !== null && pendingNoteRef.current?.id === id) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        pendingNoteRef.current = null;
      }
      setUserNotes((prev) => {
        const next = prev.filter((n) => n.id !== id);
        saveLocalUserNotes(next, '408');
        if (activeNoteId === id) {
          setActiveNoteId(next[0]?.id || data?.notes[0]?.id || 'f408-wangdao-os');
        }
        return next;
      });
      if (isLoggedIn) {
        void deleteUserNoteCloud(id);
      }
    },
    [activeNoteId, data, isLoggedIn]
  );

  const handleForkBuiltInNote = useCallback(
    (doc: StudyNoteDoc) => {
      handleCreateUserNote({
        title: `${doc.title}（我的批注版）`,
        category: doc.category || '408 真题复盘',
        tags: ['批注整理'],
        content: doc.content,
      });
    },
    [handleCreateUserNote]
  );

  useEffect(() => {
    let alive = true;
    load408SprintData().then(([cn, notes, algo]) => {
      if (alive) setData({ cn, notes, algo });
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleAlgoDone = (id: string) => {
    setAlgoDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(ALGO_DONE_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filteredAlgoItems = useMemo(() => {
    if (!data) return [];
    const q = algoSearch.trim().toLowerCase();
    return data.algo.items.filter((it) => {
      if (algoCh !== 0 && it.chapter !== algoCh) return false;
      if (algoKind !== 'all') {
        if (algoKind === 'method') {
          if (it.kind !== 'method' && it.kind !== 'mindmap') return false;
        } else if (it.kind !== algoKind) {
          return false;
        }
      }
      if (q && !`${it.title} ${it.summary} ${data.algo.chapters[String(it.chapter)] || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, algoCh, algoKind, algoSearch]);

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
    const builtInCats = data ? data.notes.map((n) => n.category) : [];
    const userCats = userNotes.map((n) => n.category);
    return ['全部', '我的笔记', ...new Set([...userCats, ...builtInCats])];
  }, [data, userNotes]);

  const visibleUserNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return userNotes.filter((n) => {
      if (noteCat !== '全部' && noteCat !== '我的笔记' && n.category !== noteCat) return false;
      if (q) {
        const hay = `${n.title} ${n.category} ${n.tags.join(' ')} ${n.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [userNotes, noteCat, noteSearch]);

  const visibleBuiltInNotes = useMemo(() => {
    if (!data) return [];
    if (noteCat === '我的笔记') return [];
    const q = noteSearch.trim().toLowerCase();
    return data.notes.filter((n) => {
      if (noteCat !== '全部' && n.category !== noteCat) return false;
      if (q) {
        const hay = `${n.title} ${n.category} ${n.subtitle || ''} ${n.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, noteCat, noteSearch]);

  const activeUserNote = useMemo(
    () => userNotes.find((n) => n.id === activeNoteId) || null,
    [userNotes, activeNoteId]
  );

  const currentBuiltInNote = useMemo(() => {
    if (!data || activeUserNote) return null;
    return (
      data.notes.find((n) => n.id === activeNoteId) ||
      visibleBuiltInNotes[0] ||
      data.notes[0] ||
      null
    );
  }, [data, activeNoteId, activeUserNote, visibleBuiltInNotes]);

  const allNoteTitles = useMemo(() => {
    const titles = [...userNotes.map((n) => n.title), ...(data?.notes.map((n) => n.title) || [])];
    return [...new Set(titles.filter(Boolean))];
  }, [userNotes, data]);

  const handleOpenWikiLink = useCallback(
    (targetTitle: string) => {
      const target = targetTitle.trim().toLowerCase();
      if (!target) return;
      const foundUser =
        userNotes.find((n) => n.title.toLowerCase() === target) ||
        userNotes.find((n) => n.title.toLowerCase().includes(target));
      if (foundUser) {
        setActiveNoteId(foundUser.id);
        setEditorInitialMode('read');
        return;
      }
      const foundBuiltIn =
        data?.notes.find((n) => n.title.toLowerCase() === target) ||
        data?.notes.find((n) => n.title.toLowerCase().includes(target));
      if (foundBuiltIn) {
        setActiveNoteId(foundBuiltIn.id);
        return;
      }
      // Classic Obsidian behavior: clicking an uncreated [[link]] creates the note!
      handleCreateUserNote({ title: targetTitle.trim(), category: '手写拍照' });
    },
    [userNotes, data, handleCreateUserNote]
  );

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
          className={`lab-filter-pill ${sub === 'algo-handbook' ? 'active' : ''}`}
          onClick={() => setSub('algo-handbook')}
        >
          <span>算法题讲义（新版）</span>
          <em>{data.algo.pages} 页</em>
        </button>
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
          <span>📝 我的 408 笔记库（拍照/贴图）</span>
          <em>{data.notes.length + userNotes.length} 篇</em>
        </button>
        <button
          type="button"
          className={`lab-filter-pill ${sub === 'cloud-vault' ? 'active' : ''}`}
          onClick={() => setSub('cloud-vault')}
        >
          <span>📖 网页直读教材书架</span>
          <em>{INPAGE_BOOKS_408.length} 本</em>
        </button>
      </div>

      {/* 0. 408 算法题讲义（新版，P1-P4 直播） */}
      {sub === 'algo-handbook' && (
        <section className="pol-view">
          <div className="pol-subbar">
            <div>
              <h3>《408 算法题讲义（新版，P1–P4 直播）》精讲与真题速查</h3>
              <p>
                王道 · 一休老师全书 6 章 {data.algo.pages} 页 · 收录 2009–2026 全部 18 年算法真题与 37 道章节习题 · 已刷打卡 {algoDone.size}/{data.algo.items.length}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pol-reveal-btn"
                onPointerEnter={() => warmBookReader('algo-yixiu', 265)}
                onTouchStart={() => warmBookReader('algo-yixiu', 265)}
                onClick={() => openInPageReader('algo-yixiu', 265)}
              >
                🗺️ 复习思维导图（P.265）
              </button>
              <button
                type="button"
                className="cloud-pdf-link primary"
                onPointerEnter={() => warmBookReader('algo-yixiu', 1)}
                onTouchStart={() => warmBookReader('algo-yixiu', 1)}
                onClick={() => openInPageReader('algo-yixiu', 1)}
              >
                📖 网页直读原书（可批注）
              </button>
            </div>
          </div>

          <div className="md-note-controls">
            <label className="mm-search" style={{ maxWidth: '320px' }}>
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={algoSearch}
                onChange={(e) => setAlgoSearch(e.target.value)}
                placeholder="搜年份、题号、方法或关键词（如 2025 / 折半 / 链表 / 拓扑）…"
              />
            </label>
            <select
              className="cn-ch-select"
              value={algoCh}
              onChange={(e) => setAlgoCh(Number(e.target.value))}
              aria-label="按章节筛选算法讲义"
            >
              <option value={0}>全部 6 章 ({data.algo.items.length})</option>
              {Object.entries(data.algo.chapters).map(([k, label]) => (
                <option key={k} value={Number(k)}>{label}</option>
              ))}
            </select>
            <button
              type="button"
              className={`md-filter-btn ${algoKind === 'all' ? 'active' : ''}`}
              onClick={() => setAlgoKind('all')}
            >
              全部
            </button>
            <button
              type="button"
              className={`md-filter-btn ${algoKind === 'method' ? 'active' : ''}`}
              onClick={() => setAlgoKind('method')}
            >
              方法模板
            </button>
            <button
              type="button"
              className={`md-filter-btn ${algoKind === 'exam' ? 'active' : ''}`}
              onClick={() => setAlgoKind('exam')}
            >
              ★ 408 真题 (18)
            </button>
            <button
              type="button"
              className={`md-filter-btn ${algoKind === 'exercise' ? 'active' : ''}`}
              onClick={() => setAlgoKind('exercise')}
            >
              章节习题 (37)
            </button>
          </div>

          <div className="pol-card-list">
            {filteredAlgoItems.map((it) => {
              const isDone = algoDone.has(it.id);
              const kindLabel =
                it.kind === 'exam'
                  ? '408 真题'
                  : it.kind === 'exercise'
                    ? '章节习题'
                    : it.kind === 'mindmap'
                      ? '复习导图'
                      : '方法模板';
              return (
                <article key={it.id} className={`cn-point-card ${isDone ? 'done' : ''}`}>
                  <div className="cn-point-head" style={{ cursor: 'default' }}>
                    <button
                      type="button"
                      className={`mm-check-btn ${isDone ? 'checked' : ''}`}
                      onClick={() => toggleAlgoDone(it.id)}
                      title="标记已刷完/已掌握"
                    >
                      {isDone ? '✓' : ''}
                    </button>
                    <div className="cn-point-meta">
                      <div className="md-note-tags">
                        <span className="md-cat-pill">{kindLabel}</span>
                        <span className="md-stat-pill">
                          第 {it.chapter} 章 · P.{it.page}
                          {it.answerPage ? ` / 答案 P.${it.answerPage}` : ''}
                        </span>
                        {it.highFreq && <span className="mm-badge highfreq">核心必掌握</span>}
                      </div>
                      <h4>{it.title}</h4>
                      <p style={{ margin: '6px 0 0', fontSize: '0.9rem', opacity: 0.85, lineHeight: 1.55 }}>
                        {it.summary}
                      </p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                    <button
                      type="button"
                      className="pol-reveal-btn"
                      onPointerEnter={() => warmBookReader('algo-yixiu', it.page)}
                      onTouchStart={() => warmBookReader('algo-yixiu', it.page)}
                      onClick={() => openInPageReader('algo-yixiu', it.page)}
                    >
                      📖 {it.answerPage ? `打开题目（P.${it.page}）` : `打开原书第 ${it.page} 页并批注`}
                    </button>
                    {it.answerPage && (
                      <button
                        type="button"
                        className="pol-reveal-btn"
                        onPointerEnter={() => warmBookReader('algo-yixiu', it.answerPage!)}
                        onTouchStart={() => warmBookReader('algo-yixiu', it.answerPage!)}
                        onClick={() => openInPageReader('algo-yixiu', it.answerPage!)}
                      >
                        💡 直达参考答案（P.{it.answerPage}）
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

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

      {/* 3. 我的 408 精华笔记库（Obsidian 风格：支持手机拍照手写笔记 + 电脑截屏粘贴 + 双链） */}
      {sub === 'my-notes' && (
        <section className="notes-split-layout">
          <aside className="notes-sidebar">
            <div className="obs-sidebar-actions">
              <button
                type="button"
                className="obs-new-btn"
                onClick={() =>
                  handleCreateUserNote({
                    category: '手写拍照',
                    tags: ['手写笔记'],
                  })
                }
              >
                + 📷 手写拍照笔记
              </button>
              <button
                type="button"
                className="obs-new-btn secondary"
                onClick={() =>
                  handleCreateUserNote({
                    category: '电脑截屏',
                    tags: ['截屏错题'],
                  })
                }
              >
                + 📋 截屏整理笔记
              </button>
            </div>

            <label className="obs-sidebar-search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
                placeholder="搜标题、#标签或正文…"
              />
            </label>

            <div className="notes-cat-bar">
              {noteCategories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={noteCat === c ? 'active' : ''}
                  onClick={() => {
                    setNoteCat(c);
                    if (c === '我的笔记') {
                      if (userNotes[0]) setActiveNoteId(userNotes[0].id);
                      return;
                    }
                    const firstUser = c === '全部' ? userNotes[0] : userNotes.find((n) => n.category === c);
                    if (firstUser) {
                      setActiveNoteId(firstUser.id);
                      return;
                    }
                    const firstBuiltIn = c === '全部' ? data.notes[0] : data.notes.find((n) => n.category === c);
                    if (firstBuiltIn) setActiveNoteId(firstBuiltIn.id);
                  }}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="notes-list">
              {visibleUserNotes.length > 0 && (
                <>
                  <div className="obs-section-label">
                    <span>我的笔记（可拍图/贴图）</span>
                    <span>{visibleUserNotes.length}</span>
                  </div>
                  {visibleUserNotes.map((n) => {
                    const imgCnt = countImagesInMarkdown(n.content);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        className={`notes-list-item ${activeUserNote?.id === n.id ? 'active' : ''}`}
                        onClick={() => {
                          selectNote(n.id);
                          setEditorInitialMode(typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'split' : 'read');
                        }}
                      >
                        <div className="obs-item-top">
                          {n.pinned && <span className="obs-item-badge pin">📌 置顶</span>}
                          <span className="obs-item-badge">{n.category}</span>
                        </div>
                        <strong>{n.title || '未命名笔记'}</strong>
                        <small>
                          {imgCnt > 0 ? `🖼 ${imgCnt} 图 · ` : ''}
                          {formatShortTime(n.updatedAt) || '刚刚'}
                          {n.tags.length > 0 ? ` · #${n.tags[0]}` : ''}
                        </small>
                      </button>
                    );
                  })}
                </>
              )}

              {visibleBuiltInNotes.length > 0 && (
                <>
                  <div className="obs-section-label">
                    <span>408 内置精华库</span>
                    <span>{visibleBuiltInNotes.length}</span>
                  </div>
                  {visibleBuiltInNotes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className={`notes-list-item ${!activeUserNote && currentBuiltInNote?.id === n.id ? 'active' : ''}`}
                      onClick={() => selectNote(n.id)}
                    >
                      <strong>{n.title}</strong>
                      <small>
                        {n.category} · {n.imageCount > 0 ? `${n.imageCount} 图` : `${n.charCount} 字`}
                      </small>
                    </button>
                  ))}
                </>
              )}

              {visibleUserNotes.length === 0 && visibleBuiltInNotes.length === 0 && (
                <div className="md-empty-hint" style={{ padding: '14px 8px' }}>
                  {noteCat === '我的笔记'
                    ? '还没有个人笔记，点上方「+ 📷 手写拍照笔记」或「+ 📋 截屏整理笔记」即可创建。'
                    : '没有匹配的笔记。'}
                </div>
              )}
            </div>
          </aside>

          <div className="notes-main-pane">
            {activeUserNote ? (
              <ObsidianNoteEditor
                note={activeUserNote}
                allNoteTitles={allNoteTitles}
                isLoggedIn={isLoggedIn}
                saveStatus={noteSaveStatus}
                initialMode={editorInitialMode}
                onChange={handleUpdateUserNote}
                onSaveNow={handleSaveUserNoteNow}
                onDelete={handleDeleteUserNote}
                onOpenWikiLink={handleOpenWikiLink}
              />
            ) : currentBuiltInNote ? (
              <MarkdownNoteViewer
                note={currentBuiltInNote}
                onOpenWikiLink={handleOpenWikiLink}
                headerActions={
                  <button
                    type="button"
                    className="obs-fork-btn"
                    onClick={() => handleForkBuiltInNote(currentBuiltInNote)}
                  >
                    ✎ 复制为我的可编辑笔记
                  </button>
                }
              />
            ) : (
              <div className="empty-state">
                <div>📝</div>
                <h2>创建你的第一篇 408 Obsidian 笔记</h2>
                <p>支持手机直接拍照上传手写笔记，也支持电脑截屏按 ⌘V / Ctrl+V 秒粘贴，登录后自动多端云同步。</p>
                <button
                  type="button"
                  onClick={() => handleCreateUserNote({ category: '手写拍照', tags: ['手写笔记'] })}
                >
                  + 立即新建笔记
                </button>
              </div>
            )}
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
