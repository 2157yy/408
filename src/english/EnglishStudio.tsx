import { memo, useCallback, useEffect, useState } from 'react';
import { api } from './api';
import type { ExamShelfItem, LibrarySummary } from './types';
import { BookshelfHome } from './components/BookshelfHome';
import { ExamView } from './components/ExamView';
import { VocabBookView } from './components/VocabBookView';
import { SentenceBookView } from './components/SentenceBookView';
import { AILogView } from './components/AILogView';
import { ReferenceBookView } from './components/ReferenceBookView';
import { EssaysView } from './components/EssaysView';
import { SettingsModal } from './components/SettingsModal';
import './english.css';

export type EnglishSubView = 'home' | 'vocab' | 'sentences' | 'ai-log' | 'reference' | 'essays';

type RouteState =
  | { view: 'home' }
  | { view: 'exam'; year: number }
  | { view: 'vocab' }
  | { view: 'sentences' }
  | { view: 'ai-log' }
  | { view: 'reference' }
  | { view: 'essays' };

interface EnglishStudioProps {
  activeSubView?: EnglishSubView;
  subViewNavNonce?: number;
  onSubViewChange?: (view: EnglishSubView | 'exam') => void;
}

function parseEnglishHash(): RouteState {
  const h = window.location.hash.replace(/^#\/?/, '').replace(/^english\/?/, '');
  if (h.startsWith('exam/')) {
    const y = Number(h.slice(5));
    if (y >= 2017 && y <= 2026) return { view: 'exam', year: y };
  }
  if (h === 'vocab') return { view: 'vocab' };
  if (h === 'sentences') return { view: 'sentences' };
  if (h === 'ai-log') return { view: 'ai-log' };
  if (h === 'reference') return { view: 'reference' };
  if (h === 'essays') return { view: 'essays' };
  return { view: 'home' };
}

export const EnglishStudio = memo(function EnglishStudio({
  activeSubView,
  subViewNavNonce = 0,
  onSubViewChange,
}: EnglishStudioProps) {
  const [route, setRoute] = useState<RouteState>(parseEnglishHash);
  const [exams, setExams] = useState<ExamShelfItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<LibrarySummary>({
    vocabCount: 0,
    vocabMastered: 0,
    sentencesCount: 0,
    totalQuestionsDone: 0,
    totalAttempts: 0,
    predictedTotal: 0,
    predictedRange: [0, 0],
    levelBadge: '待评估',
    aiReportsCount: 0,
    targetScore: 75,
  });
  const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // ONLY increments on actual login/logout/account-switch — NEVER during answering or submitting!
  const [accountEpoch, setAccountEpoch] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refreshLibrary = useCallback(() => {
    api
      .getLibrary()
      .then((res) => {
        setExams(res.exams);
        setSummary(res.summary);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    refreshLibrary();
    const onAccountSwitched = () => {
      setAccountEpoch((n) => n + 1);
      refreshLibrary();
    };
    const onSilentCloudUpdate = () => {
      // Quietly refresh bookshelf summary numbers without unmounting active views!
      refreshLibrary();
    };
    window.addEventListener('kaoyan-account-switched', onAccountSwitched);
    window.addEventListener('kaoyan-cloud-updated', onSilentCloudUpdate);
    return () => {
      window.removeEventListener('kaoyan-account-switched', onAccountSwitched);
      window.removeEventListener('kaoyan-cloud-updated', onSilentCloudUpdate);
    };
  }, [refreshLibrary]);

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash.startsWith('#/english')) {
        const next = parseEnglishHash();
        setRoute(next);
        onSubViewChange?.(next.view);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [onSubViewChange]);

  // Sync when user clicks an English sub-view item in the Left Sidebar
  useEffect(() => {
    if (!activeSubView || subViewNavNonce === 0) return;
    const next: RouteState = { view: activeSubView };
    const hash = activeSubView === 'home' ? '#/english' : `#/english/${activeSubView}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (activeSubView === 'home') refreshLibrary();
  }, [activeSubView, subViewNavNonce, refreshLibrary]);

  const navigate = useCallback(
    (next: RouteState) => {
      let hash = '#/english';
      if (next.view === 'exam') hash = `#/english/exam/${next.year}`;
      else if (next.view !== 'home') hash = `#/english/${next.view}`;
      if (window.location.hash !== hash) window.location.hash = hash;
      setRoute(next);
      onSubViewChange?.(next.view);
      window.scrollTo({ top: 0, behavior: 'auto' });
      if (next.view === 'home') refreshLibrary();
    },
    [onSubViewChange, refreshLibrary]
  );

  return (
    <div className="english-root">
      {loading && route.view === 'home' ? (
        <div className="app-container" style={{ textAlign: 'center', padding: '72px 24px', color: 'var(--ink-muted)' }}>
          正在整理 2017–2026 十年考研英语（二）真题书架…
        </div>
      ) : (
        <>
          {route.view === 'home' && (
            <BookshelfHome
              exams={exams}
              summary={summary}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onOpenVocab={() => navigate({ view: 'vocab' })}
              onOpenSentences={() => navigate({ view: 'sentences' })}
              onOpenAILog={() => navigate({ view: 'ai-log' })}
              onOpenReference={() => navigate({ view: 'reference' })}
              onOpenEssays={() => navigate({ view: 'essays' })}
              onOpenSettings={() => setShowSettings(true)}
            />
          )}

          {route.view === 'exam' && (
            <ExamView
              key={`${route.year}-${accountEpoch}`}
              year={route.year}
              onBack={() => navigate({ view: 'home' })}
              onOpenAILog={() => navigate({ view: 'ai-log' })}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'vocab' && (
            <VocabBookView
              key={`vocab-${accountEpoch}`}
              onBack={() => navigate({ view: 'home' })}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'sentences' && (
            <SentenceBookView
              key={`sent-${accountEpoch}`}
              onBack={() => navigate({ view: 'home' })}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'ai-log' && (
            <AILogView
              key={`ai-${accountEpoch}`}
              onBack={() => navigate({ view: 'home' })}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onOpenSettings={() => setShowSettings(true)}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'reference' && (
            <ReferenceBookView key={`ref-${accountEpoch}`} onBack={() => navigate({ view: 'home' })} />
          )}

          {route.view === 'essays' && (
            <EssaysView key={`essays-${accountEpoch}`} onBack={() => navigate({ view: 'home' })} />
          )}

          {showSettings && (
            <SettingsModal
              onClose={() => setShowSettings(false)}
              onSaved={refreshLibrary}
              onToast={showToast}
            />
          )}

          {toast && <div className="toast-banner">{toast}</div>}
        </>
      )}
    </div>
  );
});

export default EnglishStudio;
