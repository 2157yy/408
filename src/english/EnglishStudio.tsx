import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import type { ExamShelfItem, LibrarySummary } from './types';
import { BookshelfHome } from './components/BookshelfHome';
import { ExamView } from './components/ExamView';
import { VocabBookView } from './components/VocabBookView';
import { SentenceBookView } from './components/SentenceBookView';
import { AILogView } from './components/AILogView';
import { ReferenceBookView } from './components/ReferenceBookView';
import { SettingsModal } from './components/SettingsModal';
import './english.css';

type RouteState =
  | { view: 'home' }
  | { view: 'exam'; year: number }
  | { view: 'vocab' }
  | { view: 'sentences' }
  | { view: 'ai-log' }
  | { view: 'reference' };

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
  return { view: 'home' };
}

export function EnglishStudio() {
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
  const [syncEpoch, setSyncEpoch] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refreshLibrary = useCallback(() => {
    api.getLibrary().then((res) => {
      setExams(res.exams);
      setSummary(res.summary);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    refreshLibrary();
    const onCloudUpdated = () => {
      setSyncEpoch((n) => n + 1);
      refreshLibrary();
    };
    window.addEventListener('kaoyan-cloud-updated', onCloudUpdated);
    return () => window.removeEventListener('kaoyan-cloud-updated', onCloudUpdated);
  }, [refreshLibrary]);

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash.startsWith('#/english')) {
        setRoute(parseEnglishHash());
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (next: RouteState) => {
    let hash = '#/english';
    if (next.view === 'exam') hash = `#/english/exam/${next.year}`;
    else if (next.view !== 'home') hash = `#/english/${next.view}`;
    if (window.location.hash !== hash) window.location.hash = hash;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    if (next.view === 'home') refreshLibrary();
  };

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
              onOpenSettings={() => setShowSettings(true)}
            />
          )}

          {route.view === 'exam' && (
            <ExamView
              key={`${route.year}-${syncEpoch}`}
              year={route.year}
              onBack={() => navigate({ view: 'home' })}
              onOpenAILog={() => navigate({ view: 'ai-log' })}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'vocab' && (
            <VocabBookView
              key={`vocab-${syncEpoch}`}
              onBack={() => navigate({ view: 'home' })}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'sentences' && (
            <SentenceBookView
              key={`sent-${syncEpoch}`}
              onBack={() => navigate({ view: 'home' })}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'ai-log' && (
            <AILogView
              key={`ai-${syncEpoch}`}
              onBack={() => navigate({ view: 'home' })}
              onOpenExam={(y) => navigate({ view: 'exam', year: y })}
              onOpenSettings={() => setShowSettings(true)}
              onToast={showToast}
              onDataChanged={refreshLibrary}
            />
          )}

          {route.view === 'reference' && (
            <ReferenceBookView key={`ref-${syncEpoch}`} onBack={() => navigate({ view: 'home' })} />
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
}

export default EnglishStudio;
