import type {
  MarxismStudyState,
  MockExamHistory,
  MockExamSession,
  NoteStroke,
} from './types';

const STATE_KEY = 'mf-final-v1-state';
const MOCK_ACTIVE_KEY = 'mf-final-v1-mock-active';
const MOCK_HISTORY_KEY = 'mf-final-v1-mock-history';
const IDB_NAME = 'mf-final-v1-notes-db';
const IDB_STORE = 'strokes';
const IDB_VERSION = 1;

export function createDefaultState(): MarxismStudyState {
  return {
    round: 1,
    round1SeenIds: [],
    round1Completed: false,
    roundAnswers: {},
    wrongMap: {},
    historyRounds: [],
    answerVisibility: 'after-answer',
    lastQuestionId: 1,
  };
}

export function loadStudyState(): MarxismStudyState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<MarxismStudyState>;
    return {
      ...createDefaultState(),
      ...parsed,
      round1SeenIds: Array.isArray(parsed.round1SeenIds) ? parsed.round1SeenIds : [],
      roundAnswers: parsed.roundAnswers && typeof parsed.roundAnswers === 'object' ? parsed.roundAnswers : {},
      wrongMap: parsed.wrongMap && typeof parsed.wrongMap === 'object' ? parsed.wrongMap : {},
      historyRounds: Array.isArray(parsed.historyRounds) ? parsed.historyRounds : [],
    };
  } catch {
    return createDefaultState();
  }
}

export function saveStudyState(state: MarxismStudyState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActiveMock(): MockExamSession | null {
  try {
    const raw = localStorage.getItem(MOCK_ACTIVE_KEY);
    return raw ? (JSON.parse(raw) as MockExamSession) : null;
  } catch {
    return null;
  }
}

export function saveActiveMock(session: MockExamSession | null): void {
  try {
    if (!session) localStorage.removeItem(MOCK_ACTIVE_KEY);
    else localStorage.setItem(MOCK_ACTIVE_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function loadMockHistory(): MockExamHistory[] {
  try {
    const raw = localStorage.getItem(MOCK_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as MockExamHistory[]) : [];
  } catch {
    return [];
  }
}

export function saveMockHistory(items: MockExamHistory[]): void {
  try {
    localStorage.setItem(MOCK_HISTORY_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // ignore
  }
}

// ==================== Isolated IndexedDB for Per-Question Drawing Traces ====================
let dbPromise: Promise<IDBDatabase> | null = null;

function openNotesDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function loadStrokes(questionId: number): Promise<NoteStroke[]> {
  try {
    const db = await openNotesDb();
    return await new Promise<NoteStroke[]>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(questionId);
      req.onsuccess = () => {
        const val = req.result;
        resolve(Array.isArray(val) ? (val as NoteStroke[]) : []);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveStrokes(questionId: number, strokes: NoteStroke[]): Promise<void> {
  try {
    const db = await openNotesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      if (strokes.length === 0) {
        store.delete(questionId);
      } else {
        store.put(strokes, questionId);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function listNotedQuestionIds(): Promise<Set<number>> {
  try {
    const db = await openNotesDb();
    return await new Promise<Set<number>>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        const keys = Array.isArray(req.result) ? req.result : [];
        resolve(new Set(keys.map((k) => Number(k)).filter((n) => Number.isFinite(n))));
      };
      req.onerror = () => resolve(new Set());
    });
  } catch {
    return new Set();
  }
}
