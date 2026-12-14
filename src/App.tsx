import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountModal } from './AccountModal';
import { cloudSync, type CloudUser, type SyncStatus } from './cloudSync';
import { api as englishApi } from './english/api';
import type { EnglishSubView } from './english/EnglishStudio';
import { inferQuestionChapter } from './four08/chapterMeta';
import { figureNotes, figuresFor } from './knowledge';
import { relatedLab } from './questionMedia';
import type { Question } from './types';

const AnimationLab = lazy(() => import('./AnimationLab').then((m) => ({ default: m.AnimationLab })));
const EnglishStudio = lazy(() => import('./english/EnglishStudio').then((m) => ({ default: m.EnglishStudio })));
const TextbookKnowledgeView = lazy(() =>
  import('./four08/TextbookKnowledgeView').then((m) => ({ default: m.TextbookKnowledgeView }))
);
const SprintNotesView = lazy(() =>
  import('./four08/SprintNotesView').then((m) => ({ default: m.SprintNotesView }))
);
const PoliticsStudio = lazy(() =>
  import('./politics/PoliticsStudio').then((m) => ({ default: m.PoliticsStudio }))
);
const MathStudio = lazy(() =>
  import('./math/MathStudio').then((m) => ({ default: m.MathStudio }))
);
const MarxismFinalStudio = lazy(() =>
  import('./marxism-final/MarxismFinalStudio').then((m) => ({ default: m.MarxismFinalStudio }))
);
const GlobalBookReaderHost = lazy(() =>
  import('./components/BookReader').then((m) => ({ default: m.GlobalBookReaderHost }))
);

type MainSubject = 'home' | '408' | 'english' | 'politics' | 'math' | 'marxism-final';
type Four08View = 'study' | 'textbook' | 'lab' | 'sprint' | 'notes';
type PoliticsTab = 'xiaosi' | 'xiao8' | 'books' | 'mindmap';

const asset = (file: string) => `/assets/${encodeURIComponent(file)}`;
const CHOICES_KEY = 'kaoyan-408-choices-v1';

const SUBJECT_ORDER = [
  { key: 'ds', name: '数据结构', short: '数据结构' },
  { key: 'co', name: '计算机组成原理', short: '计组' },
  { key: 'os', name: '操作系统', short: '操作系统' },
  { key: 'cn', name: '计算机网络', short: '计网' },
];

function parseInitialRoute(): { main: MainSubject; four08: Four08View; eng: EnglishSubView; pol: PoliticsTab } {
  const h = window.location.hash;
  if (!h || h === '#/' || h === '#/home') return { main: 'home', four08: 'study', eng: 'home', pol: 'xiaosi' };
  if (h.startsWith('#/english')) {
    const rest = h.replace(/^#\/english\/?/, '');
    const eng: EnglishSubView =
      rest === 'vocab' || rest === 'sentences' || rest === 'ai-log' || rest === 'reference' || rest === 'essays'
        ? rest
        : 'home';
    return { main: 'english', four08: 'study', eng, pol: 'xiaosi' };
  }
  if (h.startsWith('#/politics')) {
    const rest = h.replace(/^#\/politics\/?/, '');
    const pol: PoliticsTab =
      rest === 'xiao8' || rest === 'books' || rest === 'mindmap' ? rest : 'xiaosi';
    return { main: 'politics', four08: 'study', eng: 'home', pol };
  }
  if (h.startsWith('#/math')) return { main: 'math', four08: 'study', eng: 'home', pol: 'xiaosi' };
  if (h.startsWith('#/marxism-final')) return { main: 'marxism-final', four08: 'study', eng: 'home', pol: 'xiaosi' };
  if (h.startsWith('#/408/textbook')) return { main: '408', four08: 'textbook', eng: 'home', pol: 'xiaosi' };
  if (h.startsWith('#/408/notes')) return { main: '408', four08: 'notes', eng: 'home', pol: 'xiaosi' };
  if (h.startsWith('#/408/sprint')) return { main: '408', four08: 'sprint', eng: 'home', pol: 'xiaosi' };
  if (h.startsWith('#/408/lab') || h.startsWith('#animation-lab')) return { main: '408', four08: 'lab', eng: 'home', pol: 'xiaosi' };
  return { main: '408', four08: 'study', eng: 'home', pol: 'xiaosi' };
}

function readLocal408Mastered(): Set<string> {
  try {
    return new Set(
      Object.keys(localStorage)
        .filter((key) => key.startsWith('master-') && localStorage.getItem(key) === '1')
        .map((key) => key.slice(7))
    );
  } catch {
    return new Set();
  }
}

function readSaved408Choices(): Record<string, { choice: string; submitted: boolean }> {
  try {
    const raw = localStorage.getItem(CHOICES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, { choice: string; submitted: boolean }>) : {};
  } catch {
    return {};
  }
}

/**
 * Isolated sync status widget — subscribes to cloudSync directly so background
 * syncing ("syncing" -> "synced") NEVER re-renders App / EnglishStudio / ExamView!
 */
function CloudAccountTrigger({
  compact = false,
  rail = false,
  onClick,
}: {
  compact?: boolean;
  rail?: boolean;
  onClick: () => void;
}) {
  const [user, setUser] = useState<CloudUser | null>(cloudSync.user);
  const [status, setStatus] = useState<SyncStatus>(cloudSync.status);

  useEffect(() => {
    return cloudSync.subscribe(() => {
      setUser(cloudSync.user);
      setStatus(cloudSync.status);
    });
  }, []);

  if (compact) {
    return (
      <button
        type="button"
        className={`cloud-account-btn compact ${user ? 'signed-in' : ''}`}
        onClick={onClick}
        aria-label="云端账号"
      >
        <span className={`cloud-dot ${user ? status : 'guest'}`} aria-hidden="true" />
        <span>{user ? user.displayName : '登录'}</span>
      </button>
    );
  }

  if (rail) {
    const label = user
      ? `${user.displayName}（${status === 'syncing' ? '同步中…' : status === 'error' ? '同步异常' : '云端已同步'}）`
      : '登录 / 注册云同步';
    return (
      <button
        type="button"
        className={`sidebar-account-rail ${user ? 'signed-in' : ''}`}
        onClick={onClick}
        title={label}
        aria-label={label}
      >
        <span className="rail-avatar">{user ? user.displayName.slice(0, 1).toUpperCase() : '云'}</span>
        <span className={`cloud-dot rail-dot ${user ? status : 'guest'}`} aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`sidebar-account-card ${user ? 'signed-in' : ''}`}
      onClick={onClick}
      title={user ? `已登录 ${user.displayName}，数据独立同步至 Cloudflare D1` : '登录或注册独立云端账号'}
    >
      <div className="sidebar-account-row">
        <span className={`cloud-dot ${user ? status : 'guest'}`} aria-hidden="true" />
        <strong>{user ? user.displayName : '云端账号登录 / 注册'}</strong>
      </div>
      <span className="sidebar-account-sub">
        {user
          ? status === 'syncing'
            ? '正在后台同步…'
            : status === 'error'
              ? '同步异常 · 点击重试'
              : 'Cloudflare D1 多端已同步'
          : '独立账号 · 跨设备云同步'}
      </span>
    </button>
  );
}

function QuestionFigure({ question, src, index }: { question: Question; src: string; index: number }) {
  return (
    <figure className="question-figure">
      <a href={src} target="_blank" rel="noreferrer" aria-label={`打开 ${question.id} 配图 ${index + 1}`}>
        <img
          src={src}
          alt={`${question.id} 题目配图 ${index + 1}`}
          loading={index === 0 ? 'eager' : 'lazy'}
          decoding="async"
        />
      </a>
      <figcaption>题目配图 {index + 1} · 点击查看大图</figcaption>
    </figure>
  );
}

function QuestionPrompt({ question }: { question: Question }) {
  if (!question.promptBlocks?.length) {
    return question.promptHtml ? (
      <div className="question-prompt-content" dangerouslySetInnerHTML={{ __html: question.promptHtml }} />
    ) : (
      <p className="question-prompt">{question.prompt ?? question.summary}</p>
    );
  }
  let imageIndex = 0;
  return (
    <div className="question-prompt-content">
      {question.promptBlocks.map((block, index) =>
        block.type === 'image' ? (
          <QuestionFigure key={`image-${index}`} question={question} src={block.content} index={imageIndex++} />
        ) : (
          <div className="question-prompt-block" key={`text-${index}`} dangerouslySetInnerHTML={{ __html: block.content }} />
        )
      )}
    </div>
  );
}

function App() {
  const initRoute = useMemo(() => parseInitialRoute(), []);
  const [mainSubject, setMainSubject] = useState<MainSubject>(initRoute.main);
  const [four08View, setFour08View] = useState<Four08View>(initRoute.four08);
  const [engSubView, setEngSubView] = useState<EnglishSubView | 'exam'>(initRoute.eng);
  const [polSubTab, setPolSubTab] = useState<PoliticsTab>(initRoute.pol);
  const [engNavNonce, setEngNavNonce] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [uiTheme, setUiTheme] = useState<'mist' | 'ice' | 'night'>(() => {
    try {
      const saved = localStorage.getItem('kaoyan-ui-theme');
      return saved === 'ice' || saved === 'night' ? saved : 'mist';
    } catch {
      return 'mist';
    }
  });
  useEffect(() => {
    try { localStorage.setItem('kaoyan-ui-theme', uiTheme); } catch { /* ignore */ }
  }, [uiTheme]);
  useEffect(() => {
    if (!showPreferences) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowPreferences(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [showPreferences]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kaoyan-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kaoyan-sidebar-collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        toggleSidebarCollapsed();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [toggleSidebarCollapsed]);

  // 408 Data (lazy-loaded ONLY when entering 408!)
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loaded408, setLoaded408] = useState(false);
  const fetching408Ref = useRef(false);

  // 408 Study View state
  const [labTarget, setLabTarget] = useState('dijkstra');
  const [textbookTarget, setTextbookTarget] = useState<{ subjectKey: string; chapter: number | null; nonce: number }>({
    subjectKey: 'ds',
    chapter: null,
    nonce: 0,
  });
  const [term, setTerm] = useState('');
  const [subject, setSubject] = useState('');
  const [chapterFilter, setChapterFilter] = useState<{ chapter: number; title: string } | null>(null);
  const [year, setYear] = useState('');
  const [kind, setKind] = useState('');
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [showAnswer, setShowAnswer] = useState(false);
  const [savedChoices, setSavedChoices] = useState<Record<string, { choice: string; submitted: boolean }>>(
    readSaved408Choices
  );
  const [zoom, setZoom] = useState<string | null>(null);
  const [mastered, setMastered] = useState<Set<string>>(readLocal408Mastered);

  // Cloud Account Modal state (lightweight: only modal open state & user identity!)
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(cloudSync.user);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [modalSyncSnap, setModalSyncSnap] = useState<{
    status: SyncStatus;
    lastSyncedAt: string | null;
    lastError: string | null;
  }>({
    status: cloudSync.status,
    lastSyncedAt: cloudSync.lastSyncedAt,
    lastError: cloudSync.lastError,
  });

  const hydrateUserCloud = useCallback(async (user: CloudUser) => {
    setCloudUser(user);
    await englishApi.syncWithCloudUser(user);
    const cloud408 = await cloudSync.fetch408Mastered();
    if (cloud408) {
      setMastered(new Set(cloud408));
    } else {
      setMastered(new Set());
    }
  }, []);

  useEffect(() => {
    cloudSync.init().then((u) => {
      if (u) void hydrateUserCloud(u);
    });
  }, [hydrateUserCloud]);

  // Only subscribe to modal status updates while the AccountModal is actually open!
  useEffect(() => {
    if (!showAccountModal) return;
    setModalSyncSnap({
      status: cloudSync.status,
      lastSyncedAt: cloudSync.lastSyncedAt,
      lastError: cloudSync.lastError,
    });
    return cloudSync.subscribe(() => {
      setCloudUser(cloudSync.user);
      setModalSyncSnap({
        status: cloudSync.status,
        lastSyncedAt: cloudSync.lastSyncedAt,
        lastError: cloudSync.lastError,
      });
    });
  }, [showAccountModal]);

  // Lazy-load 408 JSON datasets ONLY when 408 study or textbook view is visited
  useEffect(() => {
    if (mainSubject !== '408' || (four08View !== 'study' && four08View !== 'textbook')) return;
    if (loaded408 || fetching408Ref.current) return;
    fetching408Ref.current = true;
    Promise.all([
      fetch('/questions.json').then((r) => r.json() as Promise<Question[]>),
      fetch('/question-details.json')
        .then((r) => r.json() as Promise<Question[]>)
        .catch(() => [] as Question[]),
    ])
      .then(([base, details]) => {
        const detailById = new Map(details.map((q) => [q.id, q]));
        setQuestions(base.map((q) => ({ ...q, ...detailById.get(q.id) })));
      })
      .finally(() => {
        setLoaded408(true);
      });
  }, [mainSubject, four08View, loaded408]);

  // Sync browser hash changes
  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash;
      if (h === '' || h === '#/' || h === '#/home') {
        setMainSubject('home');
      } else if (h.startsWith('#/english')) {
        setMainSubject('english');
      } else if (h.startsWith('#/politics')) {
        setMainSubject('politics');
        const rest = h.replace(/^#\/politics\/?/, '');
        if (rest === 'xiaosi' || rest === 'xiao8' || rest === 'books' || rest === 'mindmap') {
          setPolSubTab(rest);
        }
      } else if (h.startsWith('#/math')) {
        setMainSubject('math');
      } else if (h.startsWith('#/marxism-final')) {
        setMainSubject('marxism-final');
      } else if (h.startsWith('#/408/textbook')) {
        setMainSubject('408');
        setFour08View('textbook');
      } else if (h.startsWith('#/408/notes')) {
        setMainSubject('408');
        setFour08View('notes');
      } else if (h.startsWith('#/408/sprint')) {
        setMainSubject('408');
        setFour08View('sprint');
      } else if (h.startsWith('#/408/lab')) {
        setMainSubject('408');
        setFour08View('lab');
      } else if (h === '' || h === '#/408' || h === '#/408/study') {
        setMainSubject('408');
        setFour08View('study');
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const subjects = useMemo(() => [...new Set(questions.map((q) => q.subject))], [questions]);
  const years = useMemo(() => [...new Set(questions.map((q) => q.year))].sort((a, b) => b - a), [questions]);
  const kinds = useMemo(() => [...new Set(questions.map((q) => q.group))], [questions]);

  const subjectMasteryBars = useMemo(() => {
    return SUBJECT_ORDER.map((s) => {
      const list = questions.filter((q) => q.subjectKey === s.key || q.subject === s.name);
      const done = list.filter((q) => mastered.has(q.id)).length;
      return { ...s, total: list.length, done, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
    });
  }, [questions, mastered]);

  const filtered = useMemo(() => {
    const search = term.trim().toLowerCase();
    return questions.filter((q) => {
      if (subject && q.subject !== subject) return false;
      if (chapterFilter && inferQuestionChapter(q) !== chapterFilter.chapter) return false;
      if (year && q.year !== Number(year)) return false;
      if (kind && q.group !== kind) return false;
      if (onlyUnmastered && mastered.has(q.id)) return false;
      if (search) {
        const hay = `${q.id} ${q.summary} ${q.prompt ?? ''} ${q.choices?.map((c) => c.text).join(' ') ?? ''} ${q.familyTitle} ${q.subject} ${q.bookRef}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }, [questions, term, subject, chapterFilter, year, kind, onlyUnmastered, mastered]);

  const current = filtered[index];
  const currentLab = current ? relatedLab(current) : null;
  const currentChoiceState = current ? savedChoices[current.id] : undefined;
  const selectedChoice = currentChoiceState?.choice ?? null;
  const choiceSubmitted = Boolean(currentChoiceState?.submitted);

  useEffect(() => {
    setIndex(0);
    setShowAnswer(false);
  }, [term, subject, chapterFilter, year, kind, onlyUnmastered]);

  useEffect(() => {
    if (zoom) document.body.classList.add('modal-open');
    else document.body.classList.remove('modal-open');
    return () => document.body.classList.remove('modal-open');
  }, [zoom]);

  const move = useCallback(
    (by: number) => {
      if (!filtered.length) return;
      setDirection(by);
      setShowAnswer(false);
      setIndex((n) => (n + by + filtered.length) % filtered.length);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [filtered.length]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (zoom) {
        if (event.key === 'Escape') setZoom(null);
        return;
      }
      if (
        mainSubject !== '408' ||
        four08View !== 'study' ||
        (event.target as HTMLElement)?.tagName === 'INPUT' ||
        (event.target as HTMLElement)?.tagName === 'SELECT'
      ) {
        return;
      }
      if (event.key === 'ArrowRight') move(1);
      if (event.key === 'ArrowLeft') move(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom, mainSubject, four08View, move]);

  const updateQuestionChoice = (qId: string, nextVal: { choice: string; submitted: boolean } | null) => {
    setSavedChoices((prev) => {
      const next = { ...prev };
      if (!nextVal) delete next[qId];
      else next[qId] = nextVal;
      try {
        localStorage.setItem(CHOICES_KEY, JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  };

  function toggleMaster(q: Question) {
    const next = new Set(mastered);
    if (next.has(q.id)) next.delete(q.id);
    else next.add(q.id);
    if (!cloudUser) {
      try {
        localStorage.setItem(`master-${q.id}`, next.has(q.id) ? '1' : '0');
      } catch {
        // ignore
      }
    } else {
      void cloudSync.push408Mastered([...next]);
    }
    setMastered(next);
  }

  // Navigation helpers
  const go408 = (view: Four08View) => {
    setMainSubject('408');
    setFour08View(view);
    setMobileMenuOpen(false);
    const hash = view === 'study' ? '#/408' : `#/408/${view}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goHome = () => {
    setMainSubject('home');
    setMobileMenuOpen(false);
    if (window.location.hash !== '#/home') window.location.hash = '#/home';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goEnglish = (sub: EnglishSubView = 'home') => {
    setMainSubject('english');
    setEngSubView(sub);
    setEngNavNonce((n) => n + 1);
    setMobileMenuOpen(false);
    const hash = sub === 'home' ? '#/english' : `#/english/${sub}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goPolitics = (sub: PoliticsTab = 'xiaosi') => {
    setMainSubject('politics');
    setPolSubTab(sub);
    setMobileMenuOpen(false);
    const hash = sub === 'xiaosi' ? '#/politics' : `#/politics/${sub}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goMath = () => {
    setMainSubject('math');
    setMobileMenuOpen(false);
    if (window.location.hash !== '#/math') window.location.hash = '#/math';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const goMarxismFinal = () => {
    setMainSubject('marxism-final');
    setMobileMenuOpen(false);
    if (window.location.hash !== '#/marxism-final') window.location.hash = '#/marxism-final';
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handlePracticeChapter = useCallback((subj: string, chapter: number, title: string) => {
    setSubject(subj);
    setChapterFilter({ chapter, title });
    setYear('');
    setKind('');
    setTerm('');
    setOnlyUnmastered(false);
    setMainSubject('408');
    setFour08View('study');
    window.location.hash = '#/408';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenLab = useCallback((demoId: string) => {
    setLabTarget(demoId);
    setMainSubject('408');
    setFour08View('lab');
    window.location.hash = '#/408/lab';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handlePracticeFromLab = useCallback(
    (subjectLabel: string, chapter: number, keyword: string) => {
      setSubject(subjectLabel);
      setYear('');
      setKind('');
      setOnlyUnmastered(false);
      const kw = keyword.trim().toLowerCase();
      const hasKwMatch =
        kw.length > 0 &&
        questions.some((q) => {
          if (q.subject !== subjectLabel) return false;
          const hay = `${q.id} ${q.summary} ${q.prompt ?? ''} ${q.familyTitle} ${q.bookRef}`.toLowerCase();
          return hay.includes(kw);
        });
      if (hasKwMatch) {
        setChapterFilter(null);
        setTerm(keyword);
      } else {
        setTerm('');
        setChapterFilter({ chapter, title: `第 ${chapter} 章` });
      }
      setMainSubject('408');
      setFour08View('study');
      window.location.hash = '#/408';
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [questions]
  );

  const handleJumpToTextbook = useCallback((q: Question) => {
    setTextbookTarget((prev) => ({
      subjectKey: q.subjectKey || 'ds',
      chapter: inferQuestionChapter(q),
      nonce: prev.nonce + 1,
    }));
    setMainSubject('408');
    setFour08View('textbook');
    window.location.hash = '#/408/textbook';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleEngSubViewChange = useCallback((v: EnglishSubView | 'exam') => {
    setEngSubView(v);
  }, []);

  const currentSubjectLabel =
    mainSubject === 'home'
      ? '复习首页'
      : mainSubject === '408'
      ? '408 专业课'
      : mainSubject === 'english'
        ? '考研英语（二）'
        : mainSubject === 'politics'
          ? '考研政治'
          : mainSubject === 'marxism-final'
            ? '马原期末'
            : '考研数学';

  return (
    <div className={`workspace-frame ${mainSubject === 'home' ? 'home-route' : ''}`} data-theme={uiTheme}>
      {/* Mobile / Tablet Slim Top Header */}
      <header className="mobile-topbar">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="展开学科侧边栏"
        >
          ☰
        </button>
        <div className="mobile-brand">
          <span className="brand-mark mini" aria-hidden="true">
            <svg viewBox="0 0 48 48">
              <path className="brand-page left" d="M7.5 16c5.9-1.6 11.4-.2 16.5 4.1v16.2c-5-3.6-10.5-4.7-16.5-3.3V16Z" />
              <path className="brand-page right" d="M40.5 16c-5.9-1.6-11.4-.2-16.5 4.1v16.2c5-3.6 10.5-4.7 16.5-3.3V16Z" />
              <path className="brand-page-detail" d="M12 20.2c3.8-.5 7.2.5 10.1 2.8v8.3c-3.1-2.1-6.5-2.9-10.1-2.5m24-8.6c-3.8-.5-7.2.5-10.1 2.8v8.3c3.1-2.1 6.5-2.9 10.1-2.5M24 20v16.1" />
              <path className="brand-sprout-stem" d="M24 21c0-6.1.8-10 4.2-13.4" />
              <path className="brand-sprout-leaf right" d="M27.9 11.1c.2-4.1 3.4-6.7 7.7-6.5.1 4.3-2.8 7-7.7 6.5Z" />
              <path className="brand-sprout-leaf left" d="M24.2 15.3c-1.7-3.3-4.8-4.4-8.2-3.7.4 4.1 3.4 6.5 8.2 6.5" />
            </svg>
          </span>
          <strong>{currentSubjectLabel}</strong>
        </div>
        <div className="mobile-topbar-actions">
          <button
            type="button"
            className="mobile-pref-btn"
            onClick={() => setShowPreferences(true)}
            aria-label="打开偏好设置"
            title="外观与偏好设置"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z" />
              <path d="m19.1 13.5 1.15.9-1.5 2.6-1.4-.53a7.8 7.8 0 0 1-1.8 1.04l-.25 1.48h-3l-.25-1.48a7.8 7.8 0 0 1-1.8-1.04l-1.4.53-1.5-2.6 1.15-.9a7.2 7.2 0 0 1 0-2l-1.15-.9 1.5-2.6 1.4.53a7.8 7.8 0 0 1 1.8-1.04l.25-1.48h3l.25 1.48a7.8 7.8 0 0 1 1.8 1.04l1.4-.53 1.5 2.6-1.15.9a7.2 7.2 0 0 1 0 2Z" />
            </svg>
          </button>
          <CloudAccountTrigger compact onClick={() => setShowAccountModal(true)} />
        </div>
      </header>

      {/* Mobile / Tablet One-Tap Subject Bar */}
      <nav className="mobile-subject-strip" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }} aria-label="快捷切换学科">
        <button type="button" className={mainSubject === 'home' ? 'active' : ''} onClick={() => goHome()}>
          首页
        </button>
        <button type="button" className={mainSubject === '408' ? 'active' : ''} onClick={() => go408(four08View)}>
          408
        </button>
        <button type="button" className={mainSubject === 'english' ? 'active' : ''} onClick={() => goEnglish('home')}>
          英二
        </button>
        <button type="button" className={mainSubject === 'politics' ? 'active' : ''} onClick={() => goPolitics(polSubTab)}>
          政治
        </button>
        <button type="button" className={mainSubject === 'math' ? 'active' : ''} onClick={() => goMath()}>
          数学
        </button>
        <button type="button" className={mainSubject === 'marxism-final' ? 'active' : ''} onClick={() => goMarxismFinal()}>
          马原
        </button>
      </nav>

      {/* Backdrop for mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div className="sidebar-backdrop" role="presentation" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* ==================== LEFT BIG SIDEBAR (COLLAPSIBLE) ==================== */}
      <aside
        className={`left-sidebar ${mobileMenuOpen ? 'open' : ''} ${sidebarCollapsed ? 'collapsed' : ''}`}
        aria-label="考研学科主导航"
      >
        <div className="sidebar-brand">
          <span className="brand-mark" title="考研纸上复习室" aria-label="纸上复习室标识">
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <path className="brand-page left" d="M7.5 16c5.9-1.6 11.4-.2 16.5 4.1v16.2c-5-3.6-10.5-4.7-16.5-3.3V16Z" />
              <path className="brand-page right" d="M40.5 16c-5.9-1.6-11.4-.2-16.5 4.1v16.2c5-3.6 10.5-4.7 16.5-3.3V16Z" />
              <path className="brand-page-detail" d="M12 20.2c3.8-.5 7.2.5 10.1 2.8v8.3c-3.1-2.1-6.5-2.9-10.1-2.5m24-8.6c-3.8-.5-7.2.5-10.1 2.8v8.3c3.1-2.1 6.5-2.9 10.1-2.5M24 20v16.1" />
              <path className="brand-sprout-stem" d="M24 21c0-6.1.8-10 4.2-13.4" />
              <path className="brand-sprout-leaf right" d="M27.9 11.1c.2-4.1 3.4-6.7 7.7-6.5.1 4.3-2.8 7-7.7 6.5Z" />
              <path className="brand-sprout-leaf left" d="M24.2 15.3c-1.7-3.3-4.8-4.4-8.2-3.7.4 4.1 3.4 6.5 8.2 6.5" />
            </svg>
          </span>
          <div className="sidebar-brand-copy">
            <div className="sidebar-brand-title">考研纸上复习室</div>
            <div className="sidebar-brand-sub">2027 全科备考工作台</div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? '展开侧边栏 (⌘/Ctrl + B)' : '收起侧边栏 (⌘/Ctrl + B)'}
            aria-label={sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'}
            aria-expanded={!sidebarCollapsed}
          >
            {sidebarCollapsed ? '»' : '«'}
          </button>
          <button
            type="button"
            className="sidebar-mobile-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="关闭导航"
          >
            ×
          </button>
        </div>

        <nav className="sidebar-nav">
          <button type="button" className={`sidebar-home-link ${mainSubject === 'home' ? 'active' : ''}`} onClick={goHome}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3.5 10 8.5-7 8.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19z"/><path d="M9 20.5v-7h6v7"/></svg>
            <span>首页</span>
          </button>
          <div className="sidebar-group-label">学科切换</div>

          {/* 1. 408 专业课 */}
          <div className={`sidebar-subject-block ${mainSubject === '408' ? 'active' : ''}`}>
            <button
              type="button"
              className={`sidebar-subject-btn ${mainSubject === '408' ? 'active' : ''}`}
              onClick={() => go408('study')}
              title="计算机 408（200题）"
            >
              <span className="subj-code">408</span>
              <span className="subj-name">计算机 408</span>
              <span className="subj-meta">200题</span>
            </button>
            {mainSubject === '408' && (
              <div className="sidebar-sublist">
                <button
                  type="button"
                  className={four08View === 'study' ? 'active' : ''}
                  onClick={() => go408('study')}
                >
                  真题卡片复习
                </button>
                <button
                  type="button"
                  className={four08View === 'textbook' ? 'active' : ''}
                  onClick={() => go408('textbook')}
                >
                  王道 2027 考纲知识库
                </button>
                <button
                  type="button"
                  className={four08View === 'lab' ? 'active' : ''}
                  onClick={() => go408('lab')}
                >
                  算法动画实验室 (28讲)
                </button>
                <button
                  type="button"
                  className={four08View === 'sprint' ? 'active' : ''}
                  onClick={() => go408('sprint')}
                >
                  冲刺笔记与思维导图
                </button>
                <button
                  type="button"
                  className={four08View === 'notes' ? 'active' : ''}
                  onClick={() => go408('notes')}
                >
                  📝 我的手写/截屏笔记库
                </button>
              </div>
            )}
          </div>

          {/* 2. 考研英语（二） */}
          <div className={`sidebar-subject-block ${mainSubject === 'english' ? 'active' : ''}`}>
            <button
              type="button"
              className={`sidebar-subject-btn ${mainSubject === 'english' ? 'active' : ''}`}
              onClick={() => goEnglish('home')}
              title="考研英语（二）十年真题书架"
            >
              <span className="subj-code eng">英二</span>
              <span className="subj-name">考研英语（二）</span>
              <span className="subj-meta">10年卷</span>
            </button>
            {mainSubject === 'english' && (
              <div className="sidebar-sublist">
                <button
                  type="button"
                  className={engSubView === 'home' || engSubView === 'exam' ? 'active' : ''}
                  onClick={() => goEnglish('home')}
                >
                  十年真题书架
                </button>
                <button
                  type="button"
                  className={engSubView === 'vocab' ? 'active' : ''}
                  onClick={() => goEnglish('vocab')}
                >
                  考研生词本
                </button>
                <button
                  type="button"
                  className={engSubView === 'sentences' ? 'active' : ''}
                  onClick={() => goEnglish('sentences')}
                >
                  长难句精析本
                </button>
                <button
                  type="button"
                  className={engSubView === 'ai-log' ? 'active' : ''}
                  onClick={() => goEnglish('ai-log')}
                >
                  AI 诊断与预测日志
                </button>
                <button
                  type="button"
                  className={engSubView === 'reference' ? 'active' : ''}
                  onClick={() => goEnglish('reference')}
                >
                  十年高频词宝典
                </button>
                <button
                  type="button"
                  className={engSubView === 'essays' ? 'active' : ''}
                  onClick={() => goEnglish('essays')}
                >
                  石雷鹏作文冲刺 20 篇
                </button>
              </div>
            )}
          </div>

          {/* 3. 考研政治 */}
          <div className={`sidebar-subject-block ${mainSubject === 'politics' ? 'active' : ''}`}>
            <button
              type="button"
              className={`sidebar-subject-btn ${mainSubject === 'politics' ? 'active' : ''}`}
              onClick={() => goPolitics('xiaosi')}
              title="考研政治（大牙肖四 / 肖八 / 背诵手册 / 思维导图）"
            >
              <span className="subj-code pol">政治</span>
              <span className="subj-name">考研政治</span>
              <span className="subj-meta">肖四/八</span>
            </button>
            {mainSubject === 'politics' && (
              <div className="sidebar-sublist">
                <button type="button" className={polSubTab === 'xiaosi' ? 'active' : ''} onClick={() => goPolitics('xiaosi')}>
                  肖四 · 大牙带背
                </button>
                <button type="button" className={polSubTab === 'xiao8' ? 'active' : ''} onClick={() => goPolitics('xiao8')}>
                  肖八精刷 (1–8套)
                </button>
                <button type="button" className={polSubTab === 'books' ? 'active' : ''} onClick={() => goPolitics('books')}>
                  肖秀荣/徐涛背诵库
                </button>
                <button type="button" className={polSubTab === 'mindmap' ? 'active' : ''} onClick={() => goPolitics('mindmap')}>
                  政治全科思维导图
                </button>
              </div>
            )}
          </div>

          {/* 4. 考研数学 */}
          <div className={`sidebar-subject-block ${mainSubject === 'math' ? 'active' : ''}`}>
            <button
              type="button"
              className={`sidebar-subject-btn ${mainSubject === 'math' ? 'active' : ''}`}
              onClick={() => goMath()}
              title="考研数学（线性代数全景思维导图）"
            >
              <span className="subj-code math">数学</span>
              <span className="subj-name">考研数学</span>
              <span className="subj-meta">线代导图</span>
            </button>
          </div>

          {/* 5. 临时功能区：马原期末 */}
          <div className={`sidebar-subject-block ${mainSubject === 'marxism-final' ? 'active' : ''}`}>
            <button
              type="button"
              className={`sidebar-subject-btn ${mainSubject === 'marxism-final' ? 'active' : ''}`}
              onClick={() => goMarxismFinal()}
              title="马原期末复习刷题（临时独立模块 · 1387题）"
            >
              <span className="subj-code" style={{ background: '#3d6e5c' }}>期末</span>
              <span className="subj-name">马原期末</span>
              <span className="subj-meta">1387题</span>
            </button>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-footer-full">
            <CloudAccountTrigger onClick={() => setShowAccountModal(true)} />
          </div>
          <div className="sidebar-footer-rail">
            <CloudAccountTrigger rail onClick={() => setShowAccountModal(true)} />
          </div>
        </div>
      </aside>

      <div className="ui-settings">
        <button type="button" aria-label="打开偏好设置" title="偏好设置" onClick={() => setShowPreferences(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z"/><path d="m19.1 13.5 1.15.9-1.5 2.6-1.4-.53a7.8 7.8 0 0 1-1.8 1.04l-.25 1.48h-3l-.25-1.48a7.8 7.8 0 0 1-1.8-1.04l-1.4.53-1.5-2.6 1.15-.9a7.2 7.2 0 0 1 0-2l-1.15-.9 1.5-2.6 1.4.53a7.8 7.8 0 0 1 1.8-1.04l.25-1.48h3l.25 1.48a7.8 7.8 0 0 1 1.8 1.04l1.4-.53 1.5 2.6-1.15.9a7.2 7.2 0 0 1 0 2Z"/></svg>
          <span>偏好设置</span>
        </button>
      </div>
      {showPreferences && <div className="preferences-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPreferences(false); }}>
        <section className="ui-settings-panel" role="dialog" aria-modal="true" aria-labelledby="preferences-title">
          <button className="preferences-close" type="button" aria-label="关闭偏好设置" onClick={() => setShowPreferences(false)}>×</button>
          <h2 id="preferences-title">让学习空间更适合你</h2>
          <fieldset>
            <legend>外观主题</legend>
            <div className="settings-choice-row">
              <label><input type="radio" name="ui-theme" id="ui-theme-mist" checked={uiTheme === 'mist'} onChange={() => setUiTheme('mist')} /><span className="theme-chip mist-chip" />雾松</label>
              <label><input type="radio" name="ui-theme" id="ui-theme-ice" checked={uiTheme === 'ice'} onChange={() => setUiTheme('ice')} /><span className="theme-chip ice-chip" />冰川</label>
              <label><input type="radio" name="ui-theme" id="ui-theme-night" checked={uiTheme === 'night'} onChange={() => setUiTheme('night')} /><span className="theme-chip night-chip" />夜幕</label>
            </div>
          </fieldset>
          <p>外观选择即时预览，考试和复习数据不受影响。</p>
        </section>
      </div>}

      {/* ==================== MAIN CONTENT WORKSPACE ==================== */}
      <div className="workspace-main">
        {mainSubject === 'home' && (
          <main className="home-dashboard">
            <section className="home-hero">
              <div className="home-copy">
                <span className="home-overline"><i aria-hidden="true" />给每一份认真，一个清晰的方向</span>
                <h1>把今天学懂，<br />离想去的地方更近一点。</h1>
                <p>真题、考纲、教材图解与复习进度，放在一个安静好用的学习空间里。</p>
                <div className="home-actions">
                  <button type="button" className="home-primary-action" onClick={() => go408('study')}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7" /></svg>
                    开始今天的复习
                  </button>
                  <button type="button" className="home-secondary-action" onClick={() => goEnglish('home')}>看看英语真题</button>
                </div>
              </div>
              <blockquote className="home-quote">
                <span aria-hidden="true">“</span>
                <p>每一次专注，都在把梦想变成更具体的事。</p>
                <footer>写给正在认真备考的你</footer>
                <i aria-hidden="true" />
              </blockquote>
            </section>

            <section className="home-value-section" aria-labelledby="home-value-title">
              <div className="home-section-heading"><span id="home-value-title">让备考更有方向</span><i /></div>
              <div className="home-value-list">
                <article>
                  <span className="home-value-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17H7.5A2.5 2.5 0 0 0 5 21.5z"/><path d="M5 4.5v17M9 6h7M9 10h7"/></svg></span>
                  <div><h2>从真题开始</h2><p>用 408 与英语真题练习，把知识落在真实题目里。</p></div>
                  <span className="home-value-meta">历年真题 · 逐题解析</span>
                </article>
                <article>
                  <span className="home-value-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5V4.8A2.8 2.8 0 0 1 6.8 2H20v17H7a3 3 0 0 0-3 3z"/><path d="M8 7h8M8 11h8M8 15h5"/></svg></span>
                  <div><h2>把考纲学透</h2><p>重点章节、易错提醒和教材图解彼此串联。</p></div>
                  <span className="home-value-meta">26 个章节 · 动画演示</span>
                </article>
                <article>
                  <span className="home-value-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M6 16v-5m6 5V6m6 10V8"/><path d="m4 8 5-4 4 2 6-4"/></svg></span>
                  <div><h2>看见每一步进步</h2><p>掌握情况持续记录，知道下一步从哪里继续。</p></div>
                  <span className="home-value-meta">四科学习进度 · 云端同步</span>
                </article>
              </div>
            </section>

            <section className="home-quick-start" aria-label="快速开始复习">
              <div><span>你的复习正在发生</span><strong>从今天的一小步开始</strong></div>
              <div className="home-subject-progress" aria-label="覆盖 408、英语、政治和数学四科">计算机 408 <i /> 英语（二） <i /> 政治 <i /> 数学</div>
              <button type="button" onClick={() => go408('study')}>进入学习空间 <span>›</span></button>
            </section>
          </main>
        )}

        {mainSubject === '408' && (
          <div className="app-shell">
            <header className="masthead compact-masthead">
              <div className="hero-copy">
                <div className="eyebrow">408 COMPUTER SCIENCE · 2027 WANGDAO EDITION</div>
                <h1>一题一页，慢慢想明白。</h1>
                <p>
                  围绕 <code>book/</code> 四本 2027 王道教材构建：先独立推演真题卡，再对照教材章节考纲、55 张原书图解与 28 讲交互动画。
                </p>
              </div>
              <div className="hero-stats">
                <span><b>200</b> 道真题</span>
                <i>·</i>
                <span><b>4</b> 本王道 2027 教材</span>
                <i>·</i>
                <span><b>26</b> 个章节考纲</span>
                <i>·</i>
                <span><b>{mastered.size}</b> 道已掌握</span>
              </div>
            </header>

            <nav className="top-tabs" aria-label="408 模块切换">
              <button type="button" className={four08View === 'study' ? 'selected' : ''} onClick={() => go408('study')}>
                <span>01</span> 408 真题卡片
              </button>
              <button type="button" className={four08View === 'textbook' ? 'selected' : ''} onClick={() => go408('textbook')}>
                <span>02</span> 王道 2027 考纲知识库
              </button>
              <button type="button" className={four08View === 'lab' ? 'selected' : ''} onClick={() => go408('lab')}>
                <span>03</span> 动画实验室 (28讲)
              </button>
              <button type="button" className={four08View === 'sprint' ? 'selected' : ''} onClick={() => go408('sprint')}>
                <span>04</span> 冲刺笔记与导图
              </button>
              <button type="button" className={four08View === 'notes' ? 'selected' : ''} onClick={() => go408('notes')}>
                <span>05</span> 笔记库（拍照/贴图）
              </button>
              <span className="tabs-note">2027 王道教材 + 算法题讲义 + 计网背诵手册 + Obsidian 拍照贴图笔记</span>
            </nav>

            {four08View === 'study' ? (
              <main className="study-view">
                {/* 4-Subject Mastery Progress Strip */}
                {loaded408 && (
                  <section className="subject-progress-strip" aria-label="四科掌握进度">
                    {subjectMasteryBars.map((bar) => {
                      const active = subject === bar.name;
                      return (
                        <button
                          key={bar.key}
                          type="button"
                          className={`subj-prog-pill ${active ? 'active' : ''}`}
                          onClick={() => {
                            setSubject(active ? '' : bar.name);
                            setChapterFilter(null);
                          }}
                        >
                          <div className="subj-prog-head">
                            <strong>{bar.short}</strong>
                            <span>{bar.done}/{bar.total}</span>
                          </div>
                          <div className="subj-prog-track">
                            <span style={{ width: `${bar.pct}%` }} />
                          </div>
                        </button>
                      );
                    })}
                  </section>
                )}

                <section className="filter-panel" aria-label="筛选题目">
                  <label className="search-box">
                    <span aria-hidden="true">⌕</span>
                    <input
                      value={term}
                      onChange={(e) => setTerm(e.target.value)}
                      placeholder="搜题号、算法、章节或关键词"
                      aria-label="搜索题目"
                    />
                  </label>
                  <label>
                    <span className="sr-only">课程</span>
                    <select
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        setChapterFilter(null);
                      }}
                    >
                      <option value="">全部课程</option>
                      {subjects.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="sr-only">年份</span>
                    <select value={year} onChange={(e) => setYear(e.target.value)}>
                      <option value="">全部年份</option>
                      {years.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="sr-only">题型</span>
                    <select value={kind} onChange={(e) => setKind(e.target.value)}>
                      <option value="">全部题型</option>
                      {kinds.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className={`random-button ${onlyUnmastered ? 'filter-active' : ''}`}
                    onClick={() => setOnlyUnmastered((v) => !v)}
                  >
                    {onlyUnmastered ? '✓ 仅未掌握' : '只看未掌握'}
                  </button>
                  <button
                    type="button"
                    className="random-button"
                    onClick={() => {
                      if (filtered.length) {
                        setIndex(Math.floor(Math.random() * filtered.length));
                        setShowAnswer(false);
                      }
                    }}
                  >
                    随手抽题 <span>↗</span>
                  </button>
                </section>

                {chapterFilter && (
                  <div className="chapter-filter-banner">
                    <span>
                      当前按 2027 王道教材定位刷题：<strong>{subject} · {chapterFilter.title}</strong>
                    </span>
                    <button type="button" onClick={() => setChapterFilter(null)}>
                      清除章节筛选 ×
                    </button>
                  </div>
                )}

                <div className="deck-toolbar">
                  <span>
                    {filtered.length ? (
                      <>
                        第 <b>{index + 1}</b> 张 <span className="slash">/</span> 共 {filtered.length} 张
                      </>
                    ) : (
                      '没有找到匹配题目'
                    )}
                  </span>
                  <span className="key-hint">
                    键盘 <kbd>←</kbd> <kbd>→</kbd> 翻页
                  </span>
                </div>

                {!loaded408 ? (
                  <div className="empty-state">
                    <div>✳</div>
                    <h2>正在整理 408 题目卡片…</h2>
                  </div>
                ) : current ? (
                  <section className="deck-stage" aria-live="polite">
                    <div className="paper-shadow paper-shadow-back" aria-hidden="true" />
                    <div className="paper-shadow paper-shadow-mid" aria-hidden="true" />
                    <article key={current.id} className={`question-paper ${direction > 0 ? 'enter-next' : 'enter-prev'}`}>
                      <div className="paper-topline">
                        <span>408 · QUESTION NOTE</span>
                        <span>
                          {String(index + 1).padStart(3, '0')} / {String(filtered.length).padStart(3, '0')}
                        </span>
                      </div>
                      <div className="question-heading">
                        <div>
                          <div className="question-tags">
                            <span>{current.subject}</span>
                            <span>{current.year} 年</span>
                            <span>{current.group.replace('/算法扩展', '')}</span>
                            {current.recall && <span className="recall-tag">回忆整理</span>}
                          </div>
                          <h2>
                            {current.id}
                            {current.recall ? '†' : ''} <i>·</i> {current.familyTitle}
                          </h2>
                          <p>
                            {current.choices?.length
                              ? '完整题干与选项已放入卡片，作答记录会自动保留。'
                              : '完整题干已放入卡片，开放题可先自行推演再核对解析。'}
                          </p>
                        </div>
                        <button
                          type="button"
                          className={`master-stamp ${mastered.has(current.id) ? 'done' : ''}`}
                          onClick={() => toggleMaster(current)}
                          aria-pressed={mastered.has(current.id)}
                        >
                          <span>{mastered.has(current.id) ? '✓' : '○'}</span>
                          {mastered.has(current.id) ? '已掌握' : '我能独立做'}
                        </button>
                      </div>

                      <section className="text-question-panel">
                        <div className="text-question-label">
                          <span>题目原文</span>
                          <a href={current.source} target="_blank" rel="noreferrer">
                            原题来源 ↗
                          </a>
                        </div>
                        <QuestionPrompt question={current} />
                        {!current.promptBlocks?.length &&
                          current.questionImages?.map((src, idx) => (
                            <QuestionFigure key={src} question={current} src={src} index={idx} />
                          ))}
                        {current.choices && current.choices.length > 0 && (
                          <>
                            <div className="text-question-choices" role="radiogroup" aria-label={`${current.id} 选项`}>
                              {current.choices.map((choice) => {
                                const isCorrect = current.correctAnswers?.includes(choice.key) ?? false;
                                const isWrongSelected = choiceSubmitted && selectedChoice === choice.key && !isCorrect;
                                return (
                                  <button
                                    type="button"
                                    role="radio"
                                    aria-checked={selectedChoice === choice.key}
                                    className={`choice-button ${selectedChoice === choice.key ? 'selected' : ''} ${
                                      choiceSubmitted && isCorrect ? 'correct' : ''
                                    } ${isWrongSelected ? 'incorrect' : ''}`}
                                    key={choice.key}
                                    onClick={() => {
                                      if (!choiceSubmitted) {
                                        updateQuestionChoice(current.id, { choice: choice.key, submitted: false });
                                      }
                                    }}
                                  >
                                    <span>{choice.key}</span>
                                    <span>{choice.text}</span>
                                    <i>{choiceSubmitted && isCorrect ? '✓' : isWrongSelected ? '×' : ''}</i>
                                  </button>
                                );
                              })}
                            </div>
                            <div className="choice-submit-row">
                              <button
                                type="button"
                                className="choice-submit"
                                disabled={!selectedChoice || choiceSubmitted}
                                onClick={() => {
                                  if (selectedChoice) {
                                    updateQuestionChoice(current.id, { choice: selectedChoice, submitted: true });
                                  }
                                }}
                              >
                                {choiceSubmitted ? '已提交' : '提交答案'}
                              </button>
                              {choiceSubmitted && (
                                <>
                                  <p
                                    className={`choice-result ${
                                      current.correctAnswers?.length
                                        ? current.correctAnswers.includes(selectedChoice ?? '')
                                          ? 'is-correct'
                                          : 'is-wrong'
                                        : ''
                                    }`}
                                  >
                                    {current.correctAnswers?.length
                                      ? current.correctAnswers.includes(selectedChoice ?? '')
                                        ? '回答正确。'
                                        : `再核对一下，正确答案：${current.correctAnswers.join('、')}。`
                                      : '已记录选择；参考原题答案：'}
                                  </p>
                                  {!current.correctAnswers?.length && current.answerText && (
                                    <p className="choice-answer-text">{current.answerText}</p>
                                  )}
                                  <button
                                    className="choice-reset"
                                    type="button"
                                    onClick={() => updateQuestionChoice(current.id, null)}
                                  >
                                    重新作答
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </section>

                      {currentLab && (
                        <a
                          className="related-lab-link"
                          href={`#/408/lab`}
                          onClick={(event) => {
                            event.preventDefault();
                            handleOpenLab(currentLab.id);
                          }}
                        >
                          <span className="related-lab-icon">▶</span>
                          <span>动画讲解 · {currentLab.title}</span>
                          <b>直接打开 ↗</b>
                        </a>
                      )}

                      <div className="paper-actions">
                        <button
                          type="button"
                          className={`answer-button ${showAnswer ? 'revealed' : ''}`}
                          onClick={() => setShowAnswer((open) => !open)}
                        >
                          {showAnswer ? '收起逐步解析' : '完成推演，展开解析'}
                          <span>{showAnswer ? '−' : '+'}</span>
                        </button>
                        <button
                          type="button"
                          className="textbook-jump-link"
                          onClick={() => handleJumpToTextbook(current)}
                        >
                          定位 2027 王道教材对应章节 ↗
                        </button>
                      </div>

                      {showAnswer && (
                        <div className="answer-content">
                          <div className="answer-heading">
                            <span>THINK IT THROUGH</span>
                            <h3>把每一步说清楚</h3>
                          </div>
                          <div className="step-list">
                            {current.steps.map((step, i) => (
                              <div className="answer-step" key={`${current.id}-${i}`}>
                                <span className="step-number">{String(i + 1).padStart(2, '0')}</span>
                                <div>
                                  <h4>{step.title}</h4>
                                  <p>{step.body}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="answer-checks">
                            <div>
                              <span>✓</span>
                              <p>
                                <b>答案核对</b>
                                {current.answerCheck}
                              </p>
                            </div>
                            <div>
                              <span>!</span>
                              <p>
                                <b>易错提醒</b>
                                {current.pitfall}
                              </p>
                            </div>
                          </div>
                          <section className="knowledge-section">
                            <div className="section-kicker">FROM 2027 WANGDAO TEXTBOOKS (BOOK/)</div>
                            <h3>用图把知识点想透</h3>
                            <p className="book-ref">教材定位：{current.bookRef}</p>
                            <div className="knowledge-grid">
                              {figuresFor(current).map((file) => {
                                const note = figureNotes[file];
                                return (
                                  <article className="knowledge-card" key={file}>
                                    <button
                                      type="button"
                                      className="figure-button"
                                      onClick={() => setZoom(file)}
                                      aria-label={`放大查看${note.title}`}
                                    >
                                      <img src={asset(file)} loading="lazy" decoding="async" alt={note.title} />
                                      <span>点击放大 ⤢</span>
                                    </button>
                                    <div className="knowledge-copy">
                                      <span>KNOW THE IDEA</span>
                                      <h4>{note.title}</h4>
                                      <p className="figure-caption">{note.caption}</p>
                                      <p className="plain-talk">
                                        <b>白话解释</b>
                                        {note.plain}
                                      </p>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          </section>
                        </div>
                      )}

                      <div className="paper-foot">
                        <span>慢一点，步骤就会变清楚。</span>
                        <span>{current.id} · 408 STUDY NOTES</span>
                      </div>
                    </article>
                    <div className="deck-nav">
                      <button type="button" onClick={() => move(-1)} aria-label="上一题">
                        ← <span>上一题</span>
                      </button>
                      <div className="progress-dots">
                        <span style={{ width: `${filtered.length ? ((index + 1) / filtered.length) * 100 : 0}%` }} />
                      </div>
                      <button type="button" onClick={() => move(1)} aria-label="下一题">
                        <span>下一题</span> →
                      </button>
                    </div>
                  </section>
                ) : (
                  <div className="empty-state">
                    <div>✳</div>
                    <h2>这一页暂时空着。</h2>
                    <p>换个关键词，或者清除筛选条件再找找。</p>
                    <button
                      type="button"
                      onClick={() => {
                        setTerm('');
                        setSubject('');
                        setChapterFilter(null);
                        setYear('');
                        setKind('');
                        setOnlyUnmastered(false);
                      }}
                    >
                      清除全部筛选
                    </button>
                  </div>
                )}

                <footer className="page-footer">
                  <span>
                    原题来源{' '}
                    <a href="https://zhenti.beokayy.club" target="_blank" rel="noreferrer">
                      BOK408 档案室
                    </a>
                  </span>
                  <span>2026† 为公开回忆整理版 · 考纲目录与图解来自 book/ 四本 2027 王道教材</span>
                </footer>
              </main>
            ) : four08View === 'textbook' ? (
              <Suspense fallback={<div className="empty-state"><h2>正在加载 2027 王道教材考纲知识库…</h2></div>}>
                <TextbookKnowledgeView
                  key={textbookTarget.nonce}
                  questions={questions}
                  mastered={mastered}
                  initialSubjectKey={textbookTarget.subjectKey}
                  focusChapter={textbookTarget.chapter}
                  onPracticeChapter={handlePracticeChapter}
                  onOpenLab={handleOpenLab}
                  onZoomFigure={(file) => setZoom(file)}
                />
              </Suspense>
            ) : four08View === 'sprint' || four08View === 'notes' ? (
              <Suspense fallback={<div className="empty-state"><h2>正在加载 408 冲刺笔记与思维导图…</h2></div>}>
                <SprintNotesView initialSub={four08View === 'notes' ? 'my-notes' : 'algo-handbook'} />
              </Suspense>
            ) : (
              <Suspense fallback={<div className="empty-state"><h2>正在装订动画实验室…</h2></div>}>
                <AnimationLab initialDemo={labTarget} onPracticeTopic={handlePracticeFromLab} />
              </Suspense>
            )}
          </div>
        )}

        {mainSubject === 'english' && (
          <div className="english-workspace-wrap">
            <Suspense
              fallback={
                <div className="app-shell">
                  <div className="empty-state">
                    <h2>正在打开考研英语（二）十年真题书架…</h2>
                  </div>
                </div>
              }
            >
              <EnglishStudio
                activeSubView={engSubView === 'exam' ? undefined : engSubView}
                subViewNavNonce={engNavNonce}
                onSubViewChange={handleEngSubViewChange}
              />
            </Suspense>
          </div>
        )}

        {mainSubject === 'politics' && (
          <Suspense fallback={<div className="app-shell"><div className="empty-state"><h2>正在打开考研政治冲刺工作台…</h2></div></div>}>
            <PoliticsStudio
              activeSubTab={polSubTab}
              onSubTabChange={(t) => {
                setPolSubTab(t);
                const hash = t === 'xiaosi' ? '#/politics' : `#/politics/${t}`;
                if (window.location.hash !== hash) window.location.hash = hash;
              }}
            />
          </Suspense>
        )}

        {mainSubject === 'math' && (
          <Suspense fallback={<div className="app-shell"><div className="empty-state"><h2>正在加载考研数学思维导图…</h2></div></div>}>
            <MathStudio />
          </Suspense>
        )}

        {mainSubject === 'marxism-final' && (
          <Suspense fallback={<div className="app-shell"><div className="empty-state"><h2>正在加载马原期末刷题空间…</h2></div></div>}>
            <MarxismFinalStudio />
          </Suspense>
        )}
      </div>

      {/* Textbook Figure Zoom Modal */}
      {zoom && figureNotes[zoom] && (
        <div className="zoom-backdrop" role="presentation" onClick={() => setZoom(null)}>
          <div
            className="zoom-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={figureNotes[zoom].title}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="zoom-close" onClick={() => setZoom(null)} aria-label="关闭">
              ×
            </button>
            <div className="zoom-image-wrap">
              <img src={asset(zoom)} alt={figureNotes[zoom].title} />
            </div>
            <div className="zoom-text">
              <span>2027 WANGDAO TEXTBOOK VISUAL</span>
              <h2>{figureNotes[zoom].title}</h2>
              <p>{figureNotes[zoom].plain}</p>
            </div>
          </div>
        </div>
      )}

      {/* Cloud Account Modal */}
      {showAccountModal && (
        <AccountModal
          user={cloudUser}
          status={modalSyncSnap.status}
          lastSyncedAt={modalSyncSnap.lastSyncedAt}
          lastError={modalSyncSnap.lastError}
          onClose={() => setShowAccountModal(false)}
          onAuthComplete={hydrateUserCloud}
          onForceSync={async () => {
            await englishApi.forcePushToCloud();
            await cloudSync.push408Mastered([...mastered]);
          }}
          onLogout={async () => {
            await cloudSync.logout();
            setCloudUser(null);
            englishApi.switchToGuestMode();
            setMastered(readLocal408Mastered());
          }}
        />
      )}

      {/* Global In-Page Book Reader with Highlighter / Pen / TextBox / Eraser */}
      <Suspense fallback={null}>
        <GlobalBookReaderHost />
      </Suspense>
    </div>
  );
}

export default App;
