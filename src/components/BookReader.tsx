import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Hand,
  Highlighter,
  List,
  Maximize2,
  Minimize2,
  PenTool,
  Redo2,
  Search,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cloudSync } from '../cloudSync';
import {
  getBooksRegistrySync,
  getCachedPageUrlSync,
  loadBookPageUrl,
  loadBooksRegistryCached,
  prefetchNeighborPages,
} from './bookPageCache';
import './book-reader.css';

export interface BookOutlineItem {
  title: string;
  page: number;
  level: number;
}

export interface BookRegistryItem {
  id: string;
  title: string;
  group: string;
  sub?: string;
  pages: number;
  w: number;
  h: number;
  heights?: number[];
  outline: BookOutlineItem[];
}

export type ToolMode = 'hand' | 'highlighter' | 'pen' | 'text' | 'eraser';

export interface StrokeItem {
  id: string;
  tool: 'highlighter' | 'pen';
  color: string;
  width: number; // relative to viewBox width 1000
  points: Array<[number, number]>; // normalized 0..1 relative to page box
}

export interface TextBoxItem {
  id: string;
  x: number; // 0..1
  y: number; // 0..1
  text: string;
  color: string;
  bg: 'sticky' | 'clear';
  size: 'sm' | 'md' | 'lg';
}

export interface PageAnnotation {
  strokes: StrokeItem[];
  texts: TextBoxItem[];
  bookmark?: boolean;
}

export interface BookAnnotationsStore {
  version: 1;
  lastPage?: number;
  pages: Record<string, PageAnnotation>;
}

const HIGHLIGHT_COLORS = [
  { name: '荧光黄', value: '#fde047' },
  { name: '薄荷绿', value: '#86efac' },
  { name: '樱花粉', value: '#f9a8d4' },
  { name: '天空蓝', value: '#7dd3fc' },
];

const PEN_COLORS = [
  { name: '朱砂红', value: '#dc2626' },
  { name: '藏青蓝', value: '#1d4ed8' },
  { name: '墨黑', value: '#111827' },
  { name: '松绿', value: '#047857' },
];

const HIGHLIGHT_WIDTHS = [
  { label: '细', value: 18 },
  { label: '中', value: 28 },
  { label: '粗', value: 42 },
];

const PEN_WIDTHS = [
  { label: '细', value: 3.2 },
  { label: '中', value: 5.5 },
  { label: '粗', value: 8.5 },
];

export function loadBooksRegistry(): Promise<BookRegistryItem[]> {
  return loadBooksRegistryCached();
}

export function openInPageReader(bookId: string, page = 1) {
  window.dispatchEvent(new CustomEvent('open-reader', { detail: { bookId, page } }));
}

function storageKeyFor(bookId: string): string {
  return `kaoyan-reader-notes-v1:${bookId}`;
}

function readLocalStore(bookId: string): BookAnnotationsStore {
  try {
    const raw = localStorage.getItem(storageKeyFor(bookId));
    if (raw) {
      const parsed = JSON.parse(raw) as BookAnnotationsStore;
      if (parsed && typeof parsed === 'object' && parsed.pages) return parsed;
    }
  } catch {
    // ignore
  }
  return { version: 1, pages: {} };
}

function writeLocalStore(bookId: string, store: BookAnnotationsStore) {
  try {
    localStorage.setItem(storageKeyFor(bookId), JSON.stringify(store));
  } catch {
    // ignore quota
  }
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function strokeHitTest(stroke: StrokeItem, nx: number, ny: number, aspect: number): boolean {
  const threshold = stroke.tool === 'highlighter' ? 0.045 : 0.032;
  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    return Math.hypot(nx - pts[0][0], (ny - pts[0][1]) * aspect) <= threshold;
  }
  for (let i = 1; i < pts.length; i++) {
    const d = distToSegment(
      nx,
      ny * aspect,
      pts[i - 1][0],
      pts[i - 1][1] * aspect,
      pts[i][0],
      pts[i][1] * aspect
    );
    if (d <= threshold) return true;
  }
  return false;
}

function pointsToPath(points: Array<[number, number]>, vw: number, vh: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const x = (points[0][0] * vw).toFixed(1);
    const y = (points[0][1] * vh).toFixed(1);
    return `M ${x} ${y} L ${x} ${y}`;
  }
  let d = `M ${(points[0][0] * vw).toFixed(1)} ${(points[0][1] * vh).toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const mx = (((prev[0] + cur[0]) / 2) * vw).toFixed(1);
    const my = (((prev[1] + cur[1]) / 2) * vh).toFixed(1);
    d += ` Q ${(prev[0] * vw).toFixed(1)} ${(prev[1] * vh).toFixed(1)} ${mx} ${my}`;
  }
  const last = points[points.length - 1];
  d += ` L ${(last[0] * vw).toFixed(1)} ${(last[1] * vh).toFixed(1)}`;
  return d;
}

export interface BookReaderProps {
  bookId: string;
  initialPage?: number;
  mode?: 'inline' | 'modal';
  onClose?: () => void;
  onBookChange?: (bookId: string) => void;
  bookSwitcher?: Array<{ id: string; label: string; pages?: number }>;
}

export function BookReader({
  bookId,
  initialPage,
  mode = 'inline',
  onClose,
  onBookChange,
  bookSwitcher,
}: BookReaderProps) {
  const [books, setBooks] = useState<BookRegistryItem[]>(() => getBooksRegistrySync() || []);
  const initialStartPage = useMemo(() => {
    if (initialPage && initialPage >= 1) return initialPage;
    return readLocalStore(bookId).lastPage || 1;
  }, [bookId, initialPage]);

  const [page, setPage] = useState<number>(initialStartPage);
  const [pageInput, setPageInput] = useState<string>(String(initialStartPage));
  const [sliderPreview, setSliderPreview] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [fullscreen, setFullscreen] = useState<boolean>(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [sidebarTab, setSidebarTab] = useState<'toc' | 'notes'>('toc');
  const [tocSearch, setTocSearch] = useState('');
  const [resolvedImgSrc, setResolvedImgSrc] = useState<string | null>(() =>
    getCachedPageUrlSync(bookId, initialStartPage)
  );
  const [imgStatus, setImgStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    getCachedPageUrlSync(bookId, initialStartPage) ? 'ready' : 'loading'
  );
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(860, window.innerWidth) : 820
  );

  // Annotation tool state
  const [tool, setTool] = useState<ToolMode>('hand');
  const [hlColor, setHlColor] = useState(HIGHLIGHT_COLORS[0].value);
  const [hlWidth, setHlWidth] = useState(HIGHLIGHT_WIDTHS[1].value);
  const [penColor, setPenColor] = useState(PEN_COLORS[0].value);
  const [penWidth, setPenWidth] = useState(PEN_WIDTHS[0].value);
  const [textBg, setTextBg] = useState<'sticky' | 'clear'>('sticky');

  const [store, setStore] = useState<BookAnnotationsStore>(() => readLocalStore(bookId));
  const [draftStroke, setDraftStroke] = useState<StrokeItem | null>(null);
  const [undoStack, setUndoStack] = useState<PageAnnotation[]>([]);
  const [redoStack, setRedoStack] = useState<PageAnnotation[]>([]);
  const [activeTextId, setActiveTextId] = useState<string | null>(null);
  const [syncBadge, setSyncBadge] = useState<string>('');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageBoxRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef<StrokeItem | null>(null);
  const erasingRef = useRef<boolean>(false);
  const dragTextRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const sliderTimerRef = useRef<number | null>(null);
  const swipeRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 1280);

  // Measure reading stage width so 100% zoom always fits viewport & >100% genuinely zooms with panning
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setStageWidth(w);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      if (lastWidthRef.current >= 960 && w < 960) {
        setSidebarOpen(false);
      }
      lastWidthRef.current = w;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let alive = true;
    loadBooksRegistry()
      .then((list) => {
        if (alive) setBooks(list);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const book = useMemo(() => books.find((b) => b.id === bookId) || null, [books, bookId]);

  // Reset per-book store & initial page when bookId changes
  useEffect(() => {
    const local = readLocalStore(bookId);
    setStore(local);
    const startP = initialPage && initialPage >= 1 ? initialPage : local.lastPage || 1;
    setPage(startP);
    setPageInput(String(startP));
    setSliderPreview(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveTextId(null);
    const syncHit = getCachedPageUrlSync(bookId, startP);
    setResolvedImgSrc(syncHit);
    setImgStatus(syncHit ? 'ready' : 'loading');

    // Fetch cloud notes if signed in
    if (cloudSync.user && cloudSync.apiAvailable) {
      fetch(`/api/sync/reader-notes?bookId=${encodeURIComponent(bookId)}`, { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((res: { notes?: BookAnnotationsStore | null } | null) => {
          if (!res?.notes?.pages) return;
          setStore((prev) => {
            const mergedPages: Record<string, PageAnnotation> = { ...res.notes!.pages, ...prev.pages };
            // Prefer pages with content when merging
            for (const [k, v] of Object.entries(res.notes!.pages)) {
              const loc = prev.pages[k];
              if (!loc || (loc.strokes.length === 0 && loc.texts.length === 0 && !loc.bookmark)) {
                mergedPages[k] = v;
              }
            }
            const merged: BookAnnotationsStore = {
              version: 1,
              lastPage: prev.lastPage || res.notes!.lastPage,
              pages: mergedPages,
            };
            writeLocalStore(bookId, merged);
            return merged;
          });
        })
        .catch(() => {});
    }
  }, [bookId, initialPage]);

  // Clamp page once book metadata arrives
  useEffect(() => {
    if (!book) return;
    if (page > book.pages) {
      setPage(book.pages);
      setPageInput(String(book.pages));
    }
  }, [book, page]);

  // Instant cache-first current page loader (NEVER waits for books.json!)
  useEffect(() => {
    let alive = true;
    const force = retryNonce > 0;
    const syncHit = !force ? getCachedPageUrlSync(bookId, page) : null;
    if (syncHit) {
      setResolvedImgSrc(syncHit);
      setImgStatus('ready');
      return;
    }

    setImgStatus('loading');
    loadBookPageUrl(bookId, page, { force, highPriority: true })
      .then((objectUrl) => {
        if (!alive) return;
        setResolvedImgSrc(objectUrl);
        setImgStatus('ready');
      })
      .catch(() => {
        if (!alive) return;
        setImgStatus('error');
      });

    return () => {
      alive = false;
    };
  }, [bookId, page, retryNonce]);

  // Background batch prefetch: ONLY runs AFTER the current visible page is ready!
  useEffect(() => {
    if (imgStatus !== 'ready') return;
    const timer = window.setTimeout(() => {
      void prefetchNeighborPages(bookId, page, book?.pages);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [bookId, page, book?.pages, imgStatus]);

  // Lock page scroll behind modal/fullscreen reader
  const isOverlay = mode === 'modal' || fullscreen;
  useEffect(() => {
    if (!isOverlay) return;
    document.body.classList.add('br-overlay-open');
    return () => document.body.classList.remove('br-overlay-open');
  }, [isOverlay]);

  useEffect(() => {
    return () => {
      if (sliderTimerRef.current) window.clearTimeout(sliderTimerRef.current);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const scheduleCloudSave = useCallback(
    (nextStore: BookAnnotationsStore) => {
      writeLocalStore(bookId, nextStore);
      if (!cloudSync.user || !cloudSync.apiAvailable) return;
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      setSyncBadge('同步中…');
      syncTimerRef.current = window.setTimeout(() => {
        fetch(`/api/sync/reader-notes?bookId=${encodeURIComponent(bookId)}`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: nextStore }),
        })
          .then((r) => setSyncBadge(r.ok ? '已云端保存' : '本地已存'))
          .catch(() => setSyncBadge('本地已存'));
      }, 1200);
    },
    [bookId]
  );

  const pageKey = String(page);
  const currentAnn: PageAnnotation = store.pages[pageKey] || { strokes: [], texts: [], bookmark: false };

  const commitPageAnn = useCallback(
    (nextAnn: PageAnnotation, pushUndo = true) => {
      setStore((prev) => {
        const cur = prev.pages[pageKey] || { strokes: [], texts: [], bookmark: false };
        if (pushUndo) {
          setUndoStack((u) => [...u.slice(-24), cur]);
          setRedoStack([]);
        }
        const nextPages = { ...prev.pages };
        if (nextAnn.strokes.length === 0 && nextAnn.texts.length === 0 && !nextAnn.bookmark) {
          delete nextPages[pageKey];
        } else {
          nextPages[pageKey] = nextAnn;
        }
        const nextStore: BookAnnotationsStore = { version: 1, lastPage: page, pages: nextPages };
        scheduleCloudSave(nextStore);
        return nextStore;
      });
    },
    [pageKey, page, scheduleCloudSave]
  );

  const goToPage = useCallback(
    (target: number) => {
      const maxPages = book?.pages || 9999;
      const clamped = Math.max(1, Math.min(maxPages, Math.round(target)));
      setPage(clamped);
      setPageInput(String(clamped));
      setSliderPreview(null);
      setRetryNonce(0);
      const syncHit = getCachedPageUrlSync(bookId, clamped);
      if (syncHit) {
        setResolvedImgSrc(syncHit);
        setImgStatus('ready');
      } else {
        setImgStatus('loading');
      }
      setUndoStack([]);
      setRedoStack([]);
      setActiveTextId(null);
      setStore((prev) => {
        const next = { ...prev, lastPage: clamped };
        writeLocalStore(bookId, next);
        return next;
      });
      // Scroll stage smoothly back to top on page turn
      if (stageRef.current) {
        stageRef.current.scrollTop = 0;
      }
    },
    [book?.pages, bookId]
  );

  // Keyboard shortcuts (←/→ flip page when not typing, Esc exits fullscreen/modal)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToPage(page + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPage(page - 1);
      } else if (e.key === 'Escape') {
        if (fullscreen) setFullscreen(false);
        else if (mode === 'modal' && onClose) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, goToPage, fullscreen, mode, onClose]);

  const undo = () => {
    if (undoStack.length === 0) return;
    const prevAnn = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, currentAnn]);
    commitPageAnn(prevAnn, false);
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const nextAnn = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, currentAnn]);
    commitPageAnn(nextAnn, false);
  };

  const pageWidth = book?.w || 960;
  const pageHeight = (book?.heights && book.heights[page - 1]) || book?.h || 1360;
  const aspect = pageHeight / pageWidth;
  const viewW = 1000;
  const viewH = Math.round(1000 * aspect);

  const getNormalizedCoords = (e: React.PointerEvent): [number, number] | null => {
    const rect = pageBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return null;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return [nx, ny];
  };

  const eraseAt = useCallback(
    (nx: number, ny: number) => {
      setStore((prev) => {
        const cur = prev.pages[pageKey];
        if (!cur || cur.strokes.length === 0) return prev;
        const kept = cur.strokes.filter((s) => !strokeHitTest(s, nx, ny, aspect));
        if (kept.length === cur.strokes.length) return prev;
        setUndoStack((u) => [...u.slice(-24), cur]);
        setRedoStack([]);
        const nextAnn: PageAnnotation = { ...cur, strokes: kept };
        const nextPages = { ...prev.pages };
        if (nextAnn.strokes.length === 0 && nextAnn.texts.length === 0 && !nextAnn.bookmark) {
          delete nextPages[pageKey];
        } else {
          nextPages[pageKey] = nextAnn;
        }
        const nextStore: BookAnnotationsStore = { version: 1, lastPage: page, pages: nextPages };
        scheduleCloudSave(nextStore);
        return nextStore;
      });
    },
    [pageKey, aspect, page, scheduleCloudSave]
  );

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'hand') return;
    // Ignore if user clicked inside an existing text box
    if ((e.target as HTMLElement).closest('.br-textbox')) return;

    const pt = getNormalizedCoords(e);
    if (!pt) return;
    const [nx, ny] = pt;

    if (tool === 'text') {
      e.preventDefault();
      const id = `tb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newBox: TextBoxItem = {
        id,
        x: Math.min(0.74, Math.max(0.03, nx)),
        y: Math.min(0.88, Math.max(0.03, ny)),
        text: '',
        color: penColor,
        bg: textBg,
        size: 'md',
      };
      commitPageAnn({ ...currentAnn, texts: [...currentAnn.texts, newBox] });
      setActiveTextId(id);
      return;
    }

    if (tool === 'eraser') {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      erasingRef.current = true;
      eraseAt(nx, ny);
      return;
    }

    // Pen or Highlighter
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke: StrokeItem = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool,
      color: tool === 'highlighter' ? hlColor : penColor,
      width: tool === 'highlighter' ? hlWidth : penWidth,
      points: [[nx, ny]],
    };
    drawingRef.current = stroke;
    setDraftStroke(stroke);
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (erasingRef.current) {
      const pt = getNormalizedCoords(e);
      if (pt) eraseAt(pt[0], pt[1]);
      return;
    }
    if (!drawingRef.current) return;
    const pt = getNormalizedCoords(e);
    if (!pt) return;
    const pts = drawingRef.current.points;
    const last = pts[pts.length - 1];
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.0025) return;
    const updated: StrokeItem = { ...drawingRef.current, points: [...pts, pt] };
    drawingRef.current = updated;
    setDraftStroke(updated);
  };

  const finishDrawing = () => {
    if (erasingRef.current) {
      erasingRef.current = false;
      return;
    }
    if (!drawingRef.current) return;
    const finished = drawingRef.current;
    drawingRef.current = null;
    setDraftStroke(null);
    commitPageAnn({ ...currentAnn, strokes: [...currentAnn.strokes, finished] });
  };

  // Dragging text boxes
  const startDragText = (e: React.PointerEvent, box: TextBoxItem) => {
    if ((e.target as HTMLElement).closest('button, .br-tb-actions')) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragTextRef.current = { id: box.id, startX: e.clientX, startY: e.clientY, origX: box.x, origY: box.y };
  };

  const moveDragText = (e: React.PointerEvent) => {
    const drag = dragTextRef.current;
    const rect = pageBoxRef.current?.getBoundingClientRect();
    if (!drag || !rect) return;
    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const nx = Math.max(0.01, Math.min(0.84, drag.origX + dx));
    const ny = Math.max(0.01, Math.min(0.92, drag.origY + dy));
    setStore((prev) => {
      const cur = prev.pages[pageKey];
      if (!cur) return prev;
      return {
        ...prev,
        pages: {
          ...prev.pages,
          [pageKey]: {
            ...cur,
            texts: cur.texts.map((t) => (t.id === drag.id ? { ...t, x: nx, y: ny } : t)),
          },
        },
      };
    });
  };

  const endDragText = () => {
    if (!dragTextRef.current) return;
    dragTextRef.current = null;
    scheduleCloudSave(store);
  };

  const updateTextBox = (id: string, patch: Partial<TextBoxItem>) => {
    commitPageAnn(
      {
        ...currentAnn,
        texts: currentAnn.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      },
      false
    );
  };

  const deleteTextBox = (id: string) => {
    commitPageAnn({
      ...currentAnn,
      texts: currentAnn.texts.filter((t) => t.id !== id),
    });
    if (activeTextId === id) setActiveTextId(null);
  };

  const filteredToc = useMemo(() => {
    if (!book?.outline?.length) return [];
    const q = tocSearch.trim().toLowerCase();
    if (!q) return book.outline;
    return book.outline.filter((o) => o.title.toLowerCase().includes(q));
  }, [book, tocSearch]);

  const activeTocIndex = useMemo(() => {
    if (!filteredToc.length) return -1;
    let best = -1;
    for (let i = 0; i < filteredToc.length; i++) {
      if (filteredToc[i].page <= page) best = i;
      else break;
    }
    return best;
  }, [filteredToc, page]);

  const annotatedPagesList = useMemo(() => {
    return Object.entries(store.pages)
      .map(([p, ann]) => ({
        page: Number(p),
        strokes: ann.strokes.length,
        texts: ann.texts.length,
        bookmark: Boolean(ann.bookmark),
        preview: ann.texts.find((t) => t.text.trim())?.text.trim().slice(0, 36) || '',
      }))
      .filter((x) => x.strokes > 0 || x.texts > 0 || x.bookmark)
      .sort((a, b) => a.page - b.page);
  }, [store]);

  const allStrokes = draftStroke ? [...currentAnn.strokes, draftStroke] : currentAnn.strokes;
  const hlStrokes = allStrokes.filter((s) => s.tool === 'highlighter');
  const penStrokes = allStrokes.filter((s) => s.tool === 'pen');

  // Responsive base width: fits mobile & tablet cleanly at 100%, and genuinely zooms on >100%
  const stagePad = stageWidth <= 640 ? 14 : 28;
  const basePageWidth = Math.max(260, Math.min(820, pageWidth, stageWidth - stagePad));
  const framePixelWidth = Math.round(basePageWidth * zoom);

  const handleStageTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (tool !== 'hand' || zoom > 1.02 || e.touches.length !== 1) {
      swipeRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const handleStageTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || tool !== 'hand' || zoom > 1.02 || e.changedTouches.length !== 1) return;
    const dt = Date.now() - start.time;
    if (dt > 550) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      if (dx < 0 && (!book || page < book.pages)) goToPage(page + 1);
      else if (dx > 0 && page > 1) goToPage(page - 1);
    }
  };

  return (
    <section
      className={`br-shell ${isOverlay ? 'is-overlay' : 'is-inline'}`}
      role={isOverlay ? 'dialog' : 'region'}
      aria-label={book?.title || '网页内嵌阅读器'}
    >
      {/* Top Book Switcher / Header */}
      <header className="br-header">
        <div className="br-header-left">
          <button
            type="button"
            className={`br-icon-btn ${sidebarOpen ? 'active' : ''}`}
            onClick={() => setSidebarOpen((v) => !v)}
            title="展开/收起目录与笔记侧栏"
          >
            <List size={15} />
            <span className="br-hide-xs">目录</span>
          </button>

          {bookSwitcher && bookSwitcher.length > 0 && onBookChange ? (
            <div className="br-book-tabs" role="tablist">
              {bookSwitcher.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={item.id === bookId}
                  className={`br-book-tab ${item.id === bookId ? 'active' : ''}`}
                  onClick={() => onBookChange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="br-title-block">
              <strong>{book?.title || '正在加载书目…'}</strong>
              {book && (
                <span>
                  共 {book.pages} 页 · 网页直读（支持荧光笔 / 钢笔 / 文本框 / 橡皮）
                </span>
              )}
            </div>
          )}
        </div>

        <div className="br-header-right">
          {syncBadge && <span className="br-sync-pill">{syncBadge}</span>}
          <div className="br-zoom-group">
            <button type="button" className="br-icon-btn" onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))} title="缩小">
              <ZoomOut size={15} />
            </button>
            <button type="button" className="br-zoom-label" onClick={() => setZoom(1)} title="重置缩放">
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" className="br-icon-btn" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))} title="放大">
              <ZoomIn size={15} />
            </button>
          </div>

          {mode === 'inline' && (
            <button
              type="button"
              className="br-icon-btn"
              onClick={() => setFullscreen((v) => !v)}
              title={fullscreen ? '退出全屏' : '全屏沉浸阅读'}
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              <span className="br-hide-xs">{fullscreen ? '退出全屏' : '全屏'}</span>
            </button>
          )}
          {mode === 'modal' && onClose && (
            <button type="button" className="br-icon-btn br-close-btn" onClick={onClose} title="关闭阅读器">
              <X size={16} /> 关闭
            </button>
          )}
        </div>
      </header>

      {/* Annotation & Page Navigation Toolbar */}
      <div className="br-toolbar">
        <div className="br-tool-group" role="toolbar" aria-label="批注工具">
          <button
            type="button"
            className={`br-tool-btn ${tool === 'hand' ? 'active' : ''}`}
            onClick={() => setTool('hand')}
            title="阅读模式（滚动页面）"
          >
            <Hand size={15} /> <span>阅读</span>
          </button>
          <button
            type="button"
            className={`br-tool-btn ${tool === 'highlighter' ? 'active hl' : ''}`}
            onClick={() => setTool('highlighter')}
            title="荧光笔高亮（不遮挡黑字）"
          >
            <Highlighter size={15} /> <span>荧光笔</span>
          </button>
          <button
            type="button"
            className={`br-tool-btn ${tool === 'pen' ? 'active pen' : ''}`}
            onClick={() => setTool('pen')}
            title="钢笔手写批注"
          >
            <PenTool size={15} /> <span>钢笔</span>
          </button>
          <button
            type="button"
            className={`br-tool-btn ${tool === 'text' ? 'active txt' : ''}`}
            onClick={() => setTool('text')}
            title="点击页面任意处添加可拖拽文本框"
          >
            <Type size={15} /> <span>文本框</span>
          </button>
          <button
            type="button"
            className={`br-tool-btn ${tool === 'eraser' ? 'active ers' : ''}`}
            onClick={() => setTool('eraser')}
            title="按笔画擦除荧光笔或钢笔"
          >
            <Eraser size={15} /> <span>橡皮</span>
          </button>
        </div>

        {/* Sub-options for active drawing tool */}
        {(tool === 'highlighter' || tool === 'pen' || tool === 'text') && (
          <div className="br-style-picker">
            {tool === 'highlighter' && (
              <>
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`br-swatch ${hlColor === c.value ? 'selected' : ''}`}
                    style={{ background: c.value }}
                    onClick={() => setHlColor(c.value)}
                    title={c.name}
                    aria-label={c.name}
                  />
                ))}
                <span className="br-sep" />
                {HIGHLIGHT_WIDTHS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    className={`br-size-btn ${hlWidth === w.value ? 'selected' : ''}`}
                    onClick={() => setHlWidth(w.value)}
                  >
                    {w.label}
                  </button>
                ))}
              </>
            )}
            {(tool === 'pen' || tool === 'text') && (
              <>
                {PEN_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`br-swatch ${penColor === c.value ? 'selected' : ''}`}
                    style={{ background: c.value }}
                    onClick={() => setPenColor(c.value)}
                    title={c.name}
                    aria-label={c.name}
                  />
                ))}
                <span className="br-sep" />
                {tool === 'pen' ? (
                  PEN_WIDTHS.map((w) => (
                    <button
                      key={w.value}
                      type="button"
                      className={`br-size-btn ${penWidth === w.value ? 'selected' : ''}`}
                      onClick={() => setPenWidth(w.value)}
                    >
                      {w.label}
                    </button>
                  ))
                ) : (
                  <>
                    <button
                      type="button"
                      className={`br-size-btn ${textBg === 'sticky' ? 'selected' : ''}`}
                      onClick={() => setTextBg('sticky')}
                    >
                      便签底
                    </button>
                    <button
                      type="button"
                      className={`br-size-btn ${textBg === 'clear' ? 'selected' : ''}`}
                      onClick={() => setTextBg('clear')}
                    >
                      透明字
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}

        <div className="br-action-group">
          <button type="button" className="br-icon-btn" disabled={undoStack.length === 0} onClick={undo} title="撤销">
            <Undo2 size={15} />
          </button>
          <button type="button" className="br-icon-btn" disabled={redoStack.length === 0} onClick={redo} title="重做">
            <Redo2 size={15} />
          </button>
          <button
            type="button"
            className={`br-icon-btn ${currentAnn.bookmark ? 'bookmarked' : ''}`}
            onClick={() => commitPageAnn({ ...currentAnn, bookmark: !currentAnn.bookmark })}
            title={currentAnn.bookmark ? '取消本页书签' : '收藏本页书签'}
          >
            <Bookmark size={15} fill={currentAnn.bookmark ? 'currentColor' : 'none'} />
          </button>
          {(currentAnn.strokes.length > 0 || currentAnn.texts.length > 0) && (
            <button
              type="button"
              className="br-icon-btn danger"
              onClick={() => {
                if (window.confirm(`确定清空第 ${page} 页上的全部批注吗？`)) {
                  commitPageAnn({ strokes: [], texts: [], bookmark: currentAnn.bookmark });
                }
              }}
              title="清空本页批注"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>

        {/* Pager */}
        <div className="br-pager">
          <button type="button" className="br-icon-btn" disabled={page <= 1} onClick={() => goToPage(page - 1)} title="上一页 (←)">
            <ChevronLeft size={16} />
          </button>
          <form
            className="br-page-form"
            onSubmit={(e) => {
              e.preventDefault();
              const v = parseInt(pageInput, 10);
              if (!Number.isNaN(v)) goToPage(v);
              else setPageInput(String(page));
            }}
          >
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => {
                const v = parseInt(pageInput, 10);
                if (!Number.isNaN(v) && v !== page) goToPage(v);
                else setPageInput(String(page));
              }}
              aria-label="当前页码"
            />
            <span>/ {book?.pages || '…'}</span>
          </form>
          <button
            type="button"
            className="br-icon-btn"
            disabled={!book || page >= book.pages}
            onClick={() => goToPage(page + 1)}
            title="下一页 (→)"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="br-body">
        {sidebarOpen && (
          <button
            type="button"
            className="br-sidebar-backdrop"
            aria-label="关闭目录与笔记侧栏"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        {sidebarOpen && (
          <aside className="br-sidebar">
            <div className="br-side-tabs">
              <button
                type="button"
                className={sidebarTab === 'toc' ? 'active' : ''}
                onClick={() => setSidebarTab('toc')}
              >
                <List size={13} /> 目录 ({book?.outline?.length || 0})
              </button>
              <button
                type="button"
                className={sidebarTab === 'notes' ? 'active' : ''}
                onClick={() => setSidebarTab('notes')}
              >
                <StickyNote size={13} /> 笔记页 ({annotatedPagesList.length})
              </button>
            </div>

            {sidebarTab === 'toc' ? (
              <div className="br-toc-wrap">
                {book && book.outline.length > 0 ? (
                  <>
                    <label className="br-toc-search">
                      <Search size={13} />
                      <input
                        type="search"
                        value={tocSearch}
                        onChange={(e) => setTocSearch(e.target.value)}
                        placeholder="筛选章节或专题…"
                      />
                    </label>
                    <div className="br-toc-list">
                      {filteredToc.map((item, idx) => (
                        <button
                          key={`${item.page}-${idx}`}
                          type="button"
                          className={`br-toc-item level-${Math.min(item.level, 2)} ${idx === activeTocIndex ? 'active' : ''}`}
                          onClick={() => {
                            goToPage(item.page);
                            if (window.innerWidth <= 960) setSidebarOpen(false);
                          }}
                        >
                          <span className="br-toc-title">{item.title}</span>
                          <span className="br-toc-pg">P.{item.page}</span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="br-side-empty">
                    <p>本资料按页浏览（共 {book?.pages || 0} 页），可直接点击下方页码速跳：</p>
                    {book && (
                      <div className="br-quick-pages">
                        {Array.from({ length: Math.min(book.pages, 40) }, (_, i) => i + 1).map((p) => (
                          <button
                            key={p}
                            type="button"
                            className={p === page ? 'active' : ''}
                            onClick={() => {
                              goToPage(p);
                              if (window.innerWidth <= 960) setSidebarOpen(false);
                            }}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="br-notes-list">
                {annotatedPagesList.length === 0 ? (
                  <div className="br-side-empty">
                    尚未在本书添加笔记。选择上方「荧光笔 / 钢笔 / 文本框 / 书签」即可直接在书页上做标记，自动本地保存并云端同步。
                  </div>
                ) : (
                  annotatedPagesList.map((item) => (
                    <button
                      key={item.page}
                      type="button"
                      className={`br-note-jump ${item.page === page ? 'active' : ''}`}
                      onClick={() => {
                        goToPage(item.page);
                        if (window.innerWidth <= 960) setSidebarOpen(false);
                      }}
                    >
                      <div className="br-note-jump-top">
                        <strong>第 {item.page} 页</strong>
                        <span>
                          {item.bookmark ? '🔖 ' : ''}
                          {item.strokes > 0 ? `笔画 ${item.strokes}` : ''}
                          {item.strokes > 0 && item.texts > 0 ? ' · ' : ''}
                          {item.texts > 0 ? `便签 ${item.texts}` : ''}
                        </span>
                      </div>
                      {item.preview && <small>{item.preview}</small>}
                    </button>
                  ))
                )}
              </div>
            )}
          </aside>
        )}

        {/* Page Stage */}
        <div
          ref={stageRef}
          className="br-stage"
          onTouchStart={handleStageTouchStart}
          onTouchEnd={handleStageTouchEnd}
        >
          {tool !== 'hand' && (
            <div className="br-mode-hint">
              {tool === 'highlighter' && '🖍 荧光笔模式：在页面上拖动划重点（不遮盖黑字）'}
              {tool === 'pen' && '🖊 钢笔模式：在页面上自由书写或圈画（支持 Apple Pencil / 触控 / 鼠标）'}
              {tool === 'text' && '🔤 文本框模式：点击页面空白处插入便签，拖动顶栏可移动位置'}
              {tool === 'eraser' && '🧹 橡皮模式：点按或划过荧光笔/钢笔即可整笔擦除'}
            </div>
          )}

          <div
            className="br-page-frame"
            style={{ width: `${framePixelWidth}px` }}
          >
            <div
              ref={pageBoxRef}
              className={`br-page-box tool-${tool}`}
              style={{ aspectRatio: `${pageWidth} / ${pageHeight}` }}
              onPointerDown={handleOverlayPointerDown}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={finishDrawing}
              onPointerCancel={finishDrawing}
            >
              {resolvedImgSrc && (
                <img
                  key={`${bookId}-${page}-${retryNonce}`}
                  src={resolvedImgSrc}
                  alt={`${book?.title || bookId} 第 ${page} 页`}
                  className={`br-page-img ${imgStatus === 'ready' ? 'loaded' : ''}`}
                  decoding="async"
                  draggable={false}
                  onLoad={() => setImgStatus('ready')}
                  onError={() => setImgStatus('error')}
                />
              )}

              {imgStatus === 'loading' && (
                <div className="br-page-skeleton">
                  <span className="br-spinner" aria-hidden="true" />
                  <span>正在加载第 {page} 页…</span>
                </div>
              )}
              {imgStatus === 'error' && (
                <div className="br-page-skeleton error">
                  <span>第 {page} 页加载失败，请检查网络</span>
                  <button
                    type="button"
                    onClick={() => {
                      setImgStatus('loading');
                      setRetryNonce((n) => n + 1);
                    }}
                  >
                    重试
                  </button>
                </div>
              )}

              {/* Vector Annotation Layer: Highlighter (multiply blend) + Pen */}
              <svg
                className="br-svg-layer"
                viewBox={`0 0 ${viewW} ${viewH}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <g className="br-hl-group">
                  {hlStrokes.map((s) => (
                    <path
                      key={s.id}
                      d={pointsToPath(s.points, viewW, viewH)}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={0.44}
                    />
                  ))}
                </g>
                <g>
                  {penStrokes.map((s) => (
                    <path
                      key={s.id}
                      d={pointsToPath(s.points, viewW, viewH)}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={s.width}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ))}
                </g>
              </svg>

              {/* Draggable Editable Text Boxes */}
              {currentAnn.texts.map((tb) => {
                const isEditing = activeTextId === tb.id;
                return (
                  <div
                    key={tb.id}
                    className={`br-textbox bg-${tb.bg} size-${tb.size} ${isEditing ? 'editing' : ''}`}
                    style={{ left: `${tb.x * 100}%`, top: `${tb.y * 100}%`, color: tb.color }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveTextId(tb.id);
                    }}
                  >
                    <div
                      className="br-tb-bar"
                      onPointerDown={(e) => startDragText(e, tb)}
                      onPointerMove={moveDragText}
                      onPointerUp={endDragText}
                      onPointerCancel={endDragText}
                    >
                      <span className="br-tb-drag">⋮⋮ 拖动</span>
                      <div className="br-tb-actions" onPointerDown={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTextBox(tb.id, { bg: tb.bg === 'sticky' ? 'clear' : 'sticky' });
                          }}
                          title="切换便签底色/透明"
                        >
                          {tb.bg === 'sticky' ? '透明' : '便签'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTextBox(tb.id);
                          }}
                          title="删除文本框"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={tb.text}
                      placeholder="输入笔记…"
                      rows={Math.max(1, tb.text.split('\n').length)}
                      autoFocus={isEditing && tb.text === ''}
                      onChange={(e) => updateTextBox(tb.id, { text: e.target.value })}
                      onFocus={() => setActiveTextId(tb.id)}
                      onPointerDown={(e) => e.stopPropagation()}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Quick Flip Bar */}
          {book && (
            <div className="br-bottom-bar">
              <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                ← 上一页
              </button>
              <div className="br-slider-wrap">
                {sliderPreview !== null && (
                  <span className="br-slider-badge">P.{sliderPreview}</span>
                )}
                <input
                  type="range"
                  min={1}
                  max={book.pages}
                  value={sliderPreview ?? page}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setSliderPreview(nextVal);
                    if (sliderTimerRef.current) window.clearTimeout(sliderTimerRef.current);
                    sliderTimerRef.current = window.setTimeout(() => {
                      goToPage(nextVal);
                    }, 180);
                  }}
                  onPointerUp={() => {
                    if (sliderPreview !== null) {
                      if (sliderTimerRef.current) window.clearTimeout(sliderTimerRef.current);
                      goToPage(sliderPreview);
                    }
                  }}
                  onTouchEnd={() => {
                    if (sliderPreview !== null) {
                      if (sliderTimerRef.current) window.clearTimeout(sliderTimerRef.current);
                      goToPage(sliderPreview);
                    }
                  }}
                  aria-label="进度拖动翻页"
                />
              </div>
              <button type="button" disabled={page >= book.pages} onClick={() => goToPage(page + 1)}>
                下一页 →
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Global modal host listening for `open-reader` events dispatched from 408 / English / Politics */
export function GlobalBookReaderHost() {
  const [target, setTarget] = useState<{ bookId: string; page: number } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent<{ bookId?: string; page?: number }>;
      if (ce.detail?.bookId) {
        setTarget({ bookId: ce.detail.bookId, page: ce.detail.page || 1 });
      }
    };
    window.addEventListener('open-reader', handler);
    return () => window.removeEventListener('open-reader', handler);
  }, []);

  if (!target) return null;
  return (
    <BookReader
      bookId={target.bookId}
      initialPage={target.page}
      mode="modal"
      onClose={() => setTarget(null)}
    />
  );
}
