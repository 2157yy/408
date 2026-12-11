import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import './mindmap.css';

export interface MindMapNode {
  id: string;
  title: string;
  note?: string;
  tag?: 'mine' | 'enriched' | 'highfreq';
  children?: MindMapNode[];
}

export interface MindMapDoc {
  id: string;
  subject: 'politics' | '408' | 'math';
  title: string;
  subtitle: string;
  originalSummary: string;
  enrichedSummary: string;
  roots: MindMapNode[];
}

interface BranchTheme {
  name: string;
  accent: string;
  border: string;
  l1Bg: string;
  ink: string;
  ring: string;
}

const BRANCH_THEMES: BranchTheme[] = [
  {
    name: 'indigo-jade',
    accent: '#315b4d',
    border: '#b8d3c5',
    l1Bg: '#edf5f1',
    ink: '#1d4034',
    ring: 'rgba(49, 91, 77, 0.24)',
  },
  {
    name: 'warm-amber',
    accent: '#b45309',
    border: '#e5c69a',
    l1Bg: '#fdf4e6',
    ink: '#783507',
    ring: 'rgba(180, 83, 9, 0.22)',
  },
  {
    name: 'deep-navy',
    accent: '#1e40af',
    border: '#b7c8ec',
    l1Bg: '#eef3fc',
    ink: '#183182',
    ring: 'rgba(30, 64, 175, 0.2)',
  },
  {
    name: 'plum-crimson',
    accent: '#9d174d',
    border: '#e5b7c9',
    l1Bg: '#fceff4',
    ink: '#78123b',
    ring: 'rgba(157, 23, 77, 0.2)',
  },
  {
    name: 'wisteria-violet',
    accent: '#6d28d9',
    border: '#cbb8ee',
    l1Bg: '#f3effc',
    ink: '#4f1d9f',
    ring: 'rgba(109, 40, 217, 0.2)',
  },
  {
    name: 'pine-teal',
    accent: '#0f766e',
    border: '#a9d7d2',
    l1Bg: '#ecf7f6',
    ink: '#0d5952',
    ring: 'rgba(15, 118, 110, 0.22)',
  },
  {
    name: 'ochre-terracotta',
    accent: '#9a3412',
    border: '#e4bdad',
    l1Bg: '#fbf0ea',
    ink: '#75270d',
    ring: 'rgba(154, 52, 18, 0.2)',
  },
  {
    name: 'slate-cerulean',
    accent: '#0369a1',
    border: '#b0d5eb',
    l1Bg: '#edf6fb',
    ink: '#074e78',
    ring: 'rgba(3, 105, 161, 0.2)',
  },
];

const ROOT_ID = '__mm_root__';
const MIN_SCALE = 0.25;
const MAX_SCALE = 2.5;
const COL_GAP = 68;
const PADDING_X = 64;
const PADDING_Y = 56;
const ROOT_WIDTH = 218;
const L1_WIDTH = 228;
const DEEP_WIDTH = 218;

interface LayoutNode {
  id: string;
  node: MindMapNode | null; // null for synthetic root
  title: string;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  subtreeHeight: number;
  theme: BranchTheme;
  hasChildren: boolean;
  childCount: number;
  isExpanded: boolean;
  children: LayoutNode[];
}

interface LayoutEdge {
  id: string;
  fromId: string;
  toId: string;
  path: string;
  stroke: string;
  depth: number;
}

interface TreeLayout {
  root: LayoutNode;
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  nodeById: Map<string, LayoutNode>;
  worldWidth: number;
  worldHeight: number;
}

interface TransformState {
  x: number;
  y: number;
  scale: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function estimateVisualUnits(text: string): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef) ||
      (code >= 0x3000 && code <= 0x303f)
    ) {
      units += 1.0;
    } else if (code === 32) {
      units += 0.32;
    } else if ((code >= 65 && code <= 90) || code > 127) {
      units += 0.66;
    } else {
      units += 0.56;
    }
  }
  return units;
}

function estimateNodeSize(
  title: string,
  depth: number,
  hasMeta: boolean
): { width: number; height: number } {
  if (depth === 0) {
    const width = ROOT_WIDTH;
    const innerPx = width - 32;
    const unitsPerLine = Math.max(8, (innerPx / 15) * 0.9);
    const lines = Math.max(1, Math.ceil(estimateVisualUnits(title) / unitsPerLine));
    const height = Math.max(92, 32 + 16 + lines * 22 + 24);
    return { width, height };
  }

  const width = depth === 1 ? L1_WIDTH : DEEP_WIDTH;
  const fontSize = depth === 1 ? 13.5 : 13;
  const lineHeight = depth === 1 ? 20 : 19;
  // Account for horizontal padding (24px), check circle (18px), gap (8px), border (6px)
  const innerPx = width - 56;
  const unitsPerLine = Math.max(7.2, (innerPx / fontSize) * 0.85);
  const lines = Math.max(1, Math.ceil(estimateVisualUnits(title) / unitsPerLine));
  const vPad = depth === 1 ? 22 : 18;
  const metaHeight = hasMeta ? 24 : 0;
  const height = Math.max(depth === 1 ? 48 : 42, vPad + lines * lineHeight + metaHeight);
  return { width, height };
}

function buildTreeLayout(doc: MindMapDoc, expanded: Set<string>): TreeLayout {
  const rootSize = estimateNodeSize(doc.title, 0, false);

  const buildBranch = (
    node: MindMapNode,
    depth: number,
    theme: BranchTheme
  ): LayoutNode => {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isExpanded = hasChildren && expanded.has(node.id);
    const hasMeta = Boolean(node.tag || node.note);
    const { width, height } = estimateNodeSize(node.title, depth, hasMeta);

    const children: LayoutNode[] = isExpanded
      ? node.children!.map((ch) => buildBranch(ch, depth + 1, theme))
      : [];

    return {
      id: node.id,
      node,
      title: node.title,
      depth,
      x: 0,
      y: 0,
      width,
      height,
      subtreeHeight: height,
      theme,
      hasChildren,
      childCount: node.children?.length ?? 0,
      isExpanded,
      children,
    };
  };

  const rootLayout: LayoutNode = {
    id: ROOT_ID,
    node: null,
    title: doc.title,
    depth: 0,
    x: 0,
    y: 0,
    width: rootSize.width,
    height: rootSize.height,
    subtreeHeight: rootSize.height,
    theme: BRANCH_THEMES[0],
    hasChildren: doc.roots.length > 0,
    childCount: doc.roots.length,
    isExpanded: true,
    children: doc.roots.map((r, idx) =>
      buildBranch(r, 1, BRANCH_THEMES[idx % BRANCH_THEMES.length])
    ),
  };

  // Bottom-up pass: compute subtree heights
  const computeSubtree = (ln: LayoutNode): number => {
    if (ln.children.length === 0) {
      ln.subtreeHeight = ln.height;
      return ln.subtreeHeight;
    }
    const gap = ln.depth === 0 ? 26 : 14;
    let total = 0;
    for (let i = 0; i < ln.children.length; i++) {
      total += computeSubtree(ln.children[i]);
      if (i > 0) total += gap;
    }
    ln.subtreeHeight = Math.max(ln.height, total);
    return ln.subtreeHeight;
  };

  computeSubtree(rootLayout);

  // Column x offsets
  const colX = (depth: number): number => {
    if (depth === 0) return PADDING_X;
    if (depth === 1) return PADDING_X + ROOT_WIDTH + COL_GAP;
    return PADDING_X + ROOT_WIDTH + COL_GAP + L1_WIDTH + COL_GAP + (depth - 2) * (DEEP_WIDTH + COL_GAP);
  };

  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const nodeById = new Map<string, LayoutNode>();

  let maxX = 0;
  let maxY = 0;

  // Top-down pass: assign (x, y)
  const assignCoords = (ln: LayoutNode, topY: number) => {
    ln.x = colX(ln.depth);

    if (ln.children.length === 0) {
      ln.y = topY + (ln.subtreeHeight - ln.height) / 2;
    } else {
      const gap = ln.depth === 0 ? 26 : 14;
      let childrenTotal = 0;
      for (let i = 0; i < ln.children.length; i++) {
        childrenTotal += ln.children[i].subtreeHeight;
        if (i > 0) childrenTotal += gap;
      }

      let cursorY = topY + (ln.subtreeHeight - childrenTotal) / 2;
      for (const ch of ln.children) {
        assignCoords(ch, cursorY);
        cursorY += ch.subtreeHeight + gap;
      }

      const first = ln.children[0];
      const last = ln.children[ln.children.length - 1];
      const firstCenter = first.y + first.height / 2;
      const lastCenter = last.y + last.height / 2;
      ln.y = (firstCenter + lastCenter) / 2 - ln.height / 2;
    }

    nodes.push(ln);
    nodeById.set(ln.id, ln);
    if (ln.x + ln.width > maxX) maxX = ln.x + ln.width;
    if (ln.y + ln.height > maxY) maxY = ln.y + ln.height;

    const pRightX = ln.x + ln.width;
    const pCenterY = ln.y + ln.height / 2;

    for (const ch of ln.children) {
      const cLeftX = ch.x;
      const cCenterY = ch.y + ch.height / 2;
      const dx = (cLeftX - pRightX) * 0.52;
      const path = `M ${pRightX} ${pCenterY} C ${pRightX + dx} ${pCenterY}, ${cLeftX - dx} ${cCenterY}, ${cLeftX} ${cCenterY}`;
      edges.push({
        id: `${ln.id}->${ch.id}`,
        fromId: ln.id,
        toId: ch.id,
        path,
        stroke: ch.theme.accent,
        depth: ch.depth,
      });
    }
  };

  assignCoords(rootLayout, PADDING_Y);

  return {
    root: rootLayout,
    nodes,
    edges,
    nodeById,
    worldWidth: maxX + PADDING_X,
    worldHeight: maxY + PADDING_Y,
  };
}

interface IndexedTree {
  allParentIds: string[];
  totalLeaves: number;
  nodeMap: Map<string, MindMapNode>;
  parentMap: Map<string, string | null>;
  themeMap: Map<string, BranchTheme>;
  orderedNodes: MindMapNode[];
}

function indexDoc(doc: MindMapDoc): IndexedTree {
  const allParentIds: string[] = [];
  const nodeMap = new Map<string, MindMapNode>();
  const parentMap = new Map<string, string | null>();
  const themeMap = new Map<string, BranchTheme>();
  const orderedNodes: MindMapNode[] = [];
  let totalLeaves = 0;

  const walk = (node: MindMapNode, parentId: string | null, theme: BranchTheme) => {
    nodeMap.set(node.id, node);
    parentMap.set(node.id, parentId);
    themeMap.set(node.id, theme);
    orderedNodes.push(node);
    if (node.children && node.children.length > 0) {
      allParentIds.push(node.id);
      for (const ch of node.children) {
        walk(ch, node.id, theme);
      }
    } else {
      totalLeaves += 1;
    }
  };

  doc.roots.forEach((r, idx) => {
    walk(r, null, BRANCH_THEMES[idx % BRANCH_THEMES.length]);
  });

  return { allParentIds, totalLeaves, nodeMap, parentMap, themeMap, orderedNodes };
}

function getLevel2Expanded(doc: MindMapDoc): Set<string> {
  return new Set(doc.roots.filter((r) => r.children?.length).map((r) => r.id));
}

function loadDoneSet(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function subjectLabel(subject: MindMapDoc['subject']): string {
  if (subject === 'politics') return '考研政治 · 全景导图';
  if (subject === '408') return '408 统考 · 知识树';
  return '考研数学 · 知识树';
}

export function InteractiveMindMap({ doc }: { doc: MindMapDoc }) {
  const storageKey = `kaoyan-mm-done-${doc.id}`;
  const indexed = useMemo(() => indexDoc(doc), [doc]);

  // Expansion & learning states
  const [expanded, setExpanded] = useState<Set<string>>(() => getLevel2Expanded(doc));
  const [doneIds, setDoneIds] = useState<Set<string>>(() => loadDoneSet(storageKey));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wheelZoomDirect, setWheelZoomDirect] = useState(true);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [isDragging, setIsDragging] = useState(false);

  // Refs for zero-lag imperative camera transform
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const zoomTextRef = useRef<HTMLSpanElement | null>(null);
  const transformRef = useRef<TransformState>({ x: 0, y: 0, scale: 1 });
  const animTimerRef = useRef<number | null>(null);
  const zoomSyncTimerRef = useRef<number | null>(null);

  // Gesture refs
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; didDrag: boolean }>({
    x: 0,
    y: 0,
    didDrag: false,
  });
  const lastDragEndRef = useRef<number>(0);
  const lastTapRef = useRef<{ id: string | null; time: number }>({ id: null, time: 0 });
  const focusNodeByIdRef = useRef<(id: string, targetScale?: number, animate?: boolean) => void>(
    () => {}
  );
  const fitToViewRef = useRef<(animate?: boolean, customLayout?: TreeLayout) => void>(() => {});

  // Layout stabilization refs (preserve clicked node position on single expand/collapse, or fit/focus)
  const anchorNodeRef = useRef<{ id: string; oldX: number; oldCenterY: number } | null>(null);
  const pendingFitRef = useRef<boolean>(true);
  const pendingFocusIdRef = useRef<string | null>(null);

  // Sync state when `doc` changes
  const prevDocIdRef = useRef(doc.id);
  useEffect(() => {
    if (prevDocIdRef.current !== doc.id) {
      prevDocIdRef.current = doc.id;
      setExpanded(getLevel2Expanded(doc));
      setDoneIds(loadDoneSet(`kaoyan-mm-done-${doc.id}`));
      setSelectedId(null);
      setSearch('');
      setActiveMatchIdx(0);
      pendingFitRef.current = true;
    }
  }, [doc]);

  // Compute tidy-tree layout
  const layout = useMemo(() => buildTreeLayout(doc, expanded), [doc, expanded]);

  // Search matches
  const searchTrimmed = search.trim().toLowerCase();
  const matchIds = useMemo(() => {
    if (!searchTrimmed) return [];
    const hits: string[] = [];
    for (const n of indexed.orderedNodes) {
      const inTitle = n.title.toLowerCase().includes(searchTrimmed);
      const inNote = n.note ? n.note.toLowerCase().includes(searchTrimmed) : false;
      if (inTitle || inNote) hits.push(n.id);
    }
    return hits;
  }, [indexed.orderedNodes, searchTrimmed]);

  const matchSet = useMemo(() => new Set(matchIds), [matchIds]);
  const activeMatchId = matchIds.length > 0 ? matchIds[activeMatchIdx % matchIds.length] : null;

  // Apply GPU transform directly to DOM without triggering React re-renders
  const applyTransform = useCallback((next: TransformState, animate = false) => {
    const clamped: TransformState = {
      x: next.x,
      y: next.y,
      scale: clamp(next.scale, MIN_SCALE, MAX_SCALE),
    };
    transformRef.current = clamped;

    const world = worldRef.current;
    if (world) {
      if (animate) {
        world.classList.add('is-animating');
        if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
        animTimerRef.current = window.setTimeout(() => {
          worldRef.current?.classList.remove('is-animating');
        }, 260);
      } else {
        world.classList.remove('is-animating');
      }
      world.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0) scale(${clamped.scale})`;
    }

    const pct = Math.round(clamped.scale * 100);
    if (zoomTextRef.current) {
      zoomTextRef.current.textContent = `${pct}%`;
    }
    if (zoomSyncTimerRef.current) window.clearTimeout(zoomSyncTimerRef.current);
    zoomSyncTimerRef.current = window.setTimeout(() => {
      setZoomPercent(pct);
    }, 80);
  }, []);

  const fitToView = useCallback(
    (animate = true, customLayout?: TreeLayout) => {
      const stage = stageRef.current;
      const targetLayout = customLayout ?? layout;
      if (!stage) return false;
      const cw = stage.clientWidth;
      const ch = stage.clientHeight;
      if (cw <= 0 || ch <= 0) return false;

      const pad = cw < 640 ? 28 : 44;
      const sx = (cw - pad) / Math.max(1, targetLayout.worldWidth);
      const sy = (ch - pad) / Math.max(1, targetLayout.worldHeight);
      const scale = clamp(Math.min(sx, sy), MIN_SCALE, 1.12);
      const x = (cw - targetLayout.worldWidth * scale) / 2;
      const y = (ch - targetLayout.worldHeight * scale) / 2;
      applyTransform({ x, y, scale }, animate);
      return true;
    },
    [layout, applyTransform]
  );

  fitToViewRef.current = fitToView;

  const focusNodeById = useCallback(
    (id: string, targetScale?: number, animate = true) => {
      const stage = stageRef.current;
      const ln = layout.nodeById.get(id);
      if (!stage || !ln) return;
      const cw = stage.clientWidth;
      const ch = stage.clientHeight;
      const scale = clamp(
        targetScale ?? Math.max(transformRef.current.scale, 1.05),
        MIN_SCALE,
        MAX_SCALE
      );
      const cx = ln.x + ln.width / 2;
      const cy = ln.y + ln.height / 2;
      const x = cw / 2 - cx * scale;
      const y = ch / 2 - cy * scale;
      applyTransform({ x, y, scale }, animate);
    },
    [layout, applyTransform]
  );

  focusNodeByIdRef.current = focusNodeById;

  const focusRoot = useCallback(() => {
    const stage = stageRef.current;
    const rootLn = layout.root;
    if (!stage) return;
    const ch = stage.clientHeight;
    const scale = 1.0;
    const x = 36 - rootLn.x * scale;
    const y = ch / 2 - (rootLn.y + rootLn.height / 2) * scale;
    applyTransform({ x, y, scale }, true);
  }, [layout, applyTransform]);

  const zoomAtPoint = useCallback(
    (px: number, py: number, nextScale: number, animate = false) => {
      const cur = transformRef.current;
      const clampedScale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
      const wx = (px - cur.x) / cur.scale;
      const wy = (py - cur.y) / cur.scale;
      applyTransform(
        {
          x: px - wx * clampedScale,
          y: py - wy * clampedScale,
          scale: clampedScale,
        },
        animate
      );
    },
    [applyTransform]
  );

  const zoomByStep = useCallback(
    (factor: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const cx = stage.clientWidth / 2;
      const cy = stage.clientHeight / 2;
      zoomAtPoint(cx, cy, transformRef.current.scale * factor, true);
    },
    [zoomAtPoint]
  );

  const resetZoom100 = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    zoomAtPoint(stage.clientWidth / 2, stage.clientHeight / 2, 1.0, true);
  }, [zoomAtPoint]);

  // Stabilize layout changes: fit on mount/preset, preserve anchor on branch toggle, focus on search hit
  useLayoutEffect(() => {
    if (anchorNodeRef.current) {
      const { id, oldX, oldCenterY } = anchorNodeRef.current;
      anchorNodeRef.current = null;
      const newLn = layout.nodeById.get(id);
      if (newLn) {
        const cur = transformRef.current;
        const dx = (newLn.x - oldX) * cur.scale;
        const dy = (newLn.y + newLn.height / 2 - oldCenterY) * cur.scale;
        applyTransform({ x: cur.x - dx, y: cur.y - dy, scale: cur.scale }, false);
      }
      return;
    }

    if (pendingFocusIdRef.current) {
      const targetId = pendingFocusIdRef.current;
      if (layout.nodeById.has(targetId)) {
        pendingFocusIdRef.current = null;
        focusNodeById(targetId, clamp(Math.max(transformRef.current.scale, 1.06), 1.0, 1.3), true);
        return;
      }
    }

    if (pendingFitRef.current) {
      const ok = fitToView(false, layout);
      if (ok) pendingFitRef.current = false;
    }
  }, [layout, applyTransform, fitToView, focusNodeById]);

  // If container was hidden / 0-sized on first mount, auto-fit once it becomes visible
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (pendingFitRef.current && stage.clientWidth > 0 && stage.clientHeight > 0) {
        pendingFitRef.current = false;
        fitToViewRef.current(false);
      }
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  // Search effect: only runs when search text or doc changes (never hijacks manual expand/collapse)
  useEffect(() => {
    if (!searchTrimmed || matchIds.length === 0) {
      setActiveMatchIdx(0);
      return;
    }

    setActiveMatchIdx(0);
    const ancestors = new Set<string>();
    for (const id of matchIds) {
      let cur = indexed.parentMap.get(id) ?? null;
      while (cur) {
        ancestors.add(cur);
        cur = indexed.parentMap.get(cur) ?? null;
      }
    }

    const firstId = matchIds[0];
    setSelectedId(firstId);
    pendingFocusIdRef.current = firstId;

    setExpanded((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const aid of ancestors) {
        if (!next.has(aid)) {
          next.add(aid);
          changed = true;
        }
      }
      if (!changed) {
        requestAnimationFrame(() => {
          focusNodeByIdRef.current(
            firstId,
            clamp(Math.max(transformRef.current.scale, 1.06), 1.0, 1.3),
            true
          );
          pendingFocusIdRef.current = null;
        });
        return prev;
      }
      return next;
    });
  }, [searchTrimmed, matchIds, indexed.parentMap]);

  const jumpToMatch = useCallback(
    (delta: number) => {
      if (matchIds.length === 0) return;
      const nextIdx = (activeMatchIdx + delta + matchIds.length) % matchIds.length;
      setActiveMatchIdx(nextIdx);
      const targetId = matchIds[nextIdx];
      setSelectedId(targetId);
      focusNodeById(targetId, clamp(Math.max(transformRef.current.scale, 1.06), 1.0, 1.3), true);
    },
    [matchIds, activeMatchIdx, focusNodeById]
  );

  // Fullscreen body scroll lock & ESC key handling
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => fitToView(false));
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen, fitToView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreen) setIsFullscreen(false);
        else if (selectedId) setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, selectedId]);

  // Re-fit when exiting fullscreen
  const prevFullscreenRef = useRef(false);
  useEffect(() => {
    if (prevFullscreenRef.current && !isFullscreen) {
      const raf = requestAnimationFrame(() => fitToView(false));
      return () => cancelAnimationFrame(raf);
    }
    prevFullscreenRef.current = isFullscreen;
  }, [isFullscreen, fitToView]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
      if (zoomSyncTimerRef.current) window.clearTimeout(zoomSyncTimerRef.current);
    };
  }, []);

  // Wheel zoom listener (non-passive so we can preventDefault when zooming)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.mmx-detail-card')) return;
      if (!wheelZoomDirect && !e.ctrlKey && !e.metaKey) return;

      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 28;
      else if (e.deltaMode === 2) dy *= 240;
      dy = clamp(dy, -140, 140);

      const factor = Math.exp(-dy * 0.0022);
      zoomAtPoint(px, py, transformRef.current.scale * factor, false);
    };

    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  }, [wheelZoomDirect, zoomAtPoint]);

  // Pointer pan + two-finger pinch zoom (window-attached while pointers are active)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const pointers = pointersRef.current;
      if (!pointers.has(e.pointerId)) return;

      const stage = stageRef.current;
      if (!stage) return;

      const prevPt = pointers.get(e.pointerId)!;
      const nextPt = { x: e.clientX, y: e.clientY };

      if (pointers.size === 1) {
        const dx = nextPt.x - prevPt.x;
        const dy = nextPt.y - prevPt.y;
        pointers.set(e.pointerId, nextPt);

        if (!dragStartRef.current.didDrag) {
          const totalDist = Math.hypot(
            nextPt.x - dragStartRef.current.x,
            nextPt.y - dragStartRef.current.y
          );
          if (totalDist < 5) return;
          dragStartRef.current.didDrag = true;
          setIsDragging(true);
        }

        const cur = transformRef.current;
        applyTransform({ x: cur.x + dx, y: cur.y + dy, scale: cur.scale }, false);
      } else if (pointers.size === 2) {
        const entries = Array.from(pointers.entries());
        const other = entries.find(([id]) => id !== e.pointerId);
        if (!other) return;
        const otherPt = other[1];

        const rect = stage.getBoundingClientRect();
        const prevMidX = (prevPt.x + otherPt.x) / 2 - rect.left;
        const prevMidY = (prevPt.y + otherPt.y) / 2 - rect.top;
        const prevDist = Math.hypot(prevPt.x - otherPt.x, prevPt.y - otherPt.y);

        pointers.set(e.pointerId, nextPt);
        dragStartRef.current.didDrag = true;

        const nextMidX = (nextPt.x + otherPt.x) / 2 - rect.left;
        const nextMidY = (nextPt.y + otherPt.y) / 2 - rect.top;
        const nextDist = Math.hypot(nextPt.x - otherPt.x, nextPt.y - otherPt.y);

        if (prevDist > 4 && nextDist > 4) {
          const cur = transformRef.current;
          const nextScale = clamp(cur.scale * (nextDist / prevDist), MIN_SCALE, MAX_SCALE);
          const wx = (prevMidX - cur.x) / cur.scale;
          const wy = (prevMidY - cur.y) / cur.scale;
          applyTransform(
            {
              x: nextMidX - wx * nextScale,
              y: nextMidY - wy * nextScale,
              scale: nextScale,
            },
            false
          );
        }
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const pointers = pointersRef.current;
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);

      if (dragStartRef.current.didDrag) {
        lastDragEndRef.current = performance.now();
      }

      if (pointers.size === 1) {
        const remaining = Array.from(pointers.values())[0];
        dragStartRef.current = { x: remaining.x, y: remaining.y, didDrag: true };
      } else if (pointers.size === 0) {
        setIsDragging(false);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [applyTransform]);

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.mmx-controls, .mmx-detail-card, .mmx-stage-top-bar')) return;
    if (target?.closest('button')) return;

    const pointers = pointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragStartRef.current = { x: e.clientX, y: e.clientY, didDrag: false };
    } else {
      dragStartRef.current.didDrag = true;
    }
  };

  // Actions
  const toggleExpand = useCallback(
    (id: string) => {
      const ln = layout.nodeById.get(id);
      if (ln) {
        anchorNodeRef.current = { id, oldX: ln.x, oldCenterY: ln.y + ln.height / 2 };
      }
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [layout]
  );

  const toggleDone = useCallback(
    (id: string) => {
      setDoneIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        try {
          localStorage.setItem(storageKey, JSON.stringify([...next]));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    [storageKey]
  );

  const setLevel1 = () => {
    anchorNodeRef.current = null;
    pendingFitRef.current = true;
    setExpanded(new Set());
  };

  const setLevel2 = () => {
    anchorNodeRef.current = null;
    pendingFitRef.current = true;
    setExpanded(getLevel2Expanded(doc));
  };

  const setExpandAll = () => {
    anchorNodeRef.current = null;
    pendingFitRef.current = true;
    setExpanded(new Set(indexed.allParentIds));
  };

  // Detect active depth preset for toolbar button highlight
  const depthMode = useMemo<'l1' | 'l2' | 'all' | 'custom'>(() => {
    if (expanded.size === 0) return 'l1';
    if (expanded.size === indexed.allParentIds.length) return 'all';
    const l2 = getLevel2Expanded(doc);
    if (expanded.size === l2.size && Array.from(l2).every((id) => expanded.has(id))) {
      return 'l2';
    }
    return 'custom';
  }, [expanded, indexed.allParentIds.length, doc]);

  // Selected node details & breadcrumb
  const selectedNode = selectedId ? indexed.nodeMap.get(selectedId) ?? null : null;
  const selectedTheme = selectedId
    ? indexed.themeMap.get(selectedId) ?? BRANCH_THEMES[0]
    : BRANCH_THEMES[0];

  const selectedBreadcrumb = useMemo(() => {
    if (!selectedId) return '';
    const parts: string[] = [];
    let cur = indexed.parentMap.get(selectedId) ?? null;
    while (cur) {
      const p = indexed.nodeMap.get(cur);
      if (p) parts.unshift(p.title);
      cur = indexed.parentMap.get(cur) ?? null;
    }
    return parts.join(' › ');
  }, [selectedId, indexed.parentMap, indexed.nodeMap]);

  const progressRatio =
    indexed.totalLeaves > 0 ? Math.min(1, doneIds.size / indexed.totalLeaves) : 0;

  // Highlight path edges to selected or active match node
  const highlightedIds = useMemo(() => {
    const set = new Set<string>();
    const focus = activeMatchId ?? selectedId;
    if (!focus) return set;
    let cur: string | null = focus;
    while (cur) {
      set.add(cur);
      cur = indexed.parentMap.get(cur) ?? null;
    }
    set.add(ROOT_ID);
    return set;
  }, [activeMatchId, selectedId, indexed.parentMap]);

  return (
    <section className={`mmx-shell ${isFullscreen ? 'is-fullscreen' : ''}`}>
      <div className="mmx-header">
        <div className="mmx-header-copy">
          <h2>{doc.title}</h2>
          <p className="mmx-subtitle">{doc.subtitle}</p>
          <div className="mmx-meta-pills">
            <span className="mmx-meta-pill mine">保留原导图：{doc.originalSummary}</span>
            <span className="mmx-meta-pill enriched">网站补全：{doc.enrichedSummary}</span>
          </div>
        </div>

        <div className="mmx-stats-box">
          <div>
            <div className="mmx-stats-nums">
              <strong>{doneIds.size}</strong>
              <span>/ {indexed.totalLeaves}</span>
            </div>
            <span className="mmx-stats-label">要点已掌握</span>
          </div>
          <div className="mmx-stats-bar" aria-hidden="true">
            <div
              className="mmx-stats-bar-fill"
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
        </div>
      </div>

      <div className="mmx-toolbar">
        <div className="mmx-search-wrap">
          <span className="mmx-search-icon" aria-hidden="true">
            ⌕
          </span>
          <input
            type="search"
            className="mmx-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matchIds.length > 0) {
                e.preventDefault();
                jumpToMatch(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="搜索概念、定理、公式或高频考点（回车跳转下一项）…"
          />
          {searchTrimmed && (
            <div className="mmx-search-nav">
              <span className={`mmx-search-count ${matchIds.length === 0 ? 'empty' : ''}`}>
                {matchIds.length > 0 ? `${(activeMatchIdx % matchIds.length) + 1}/${matchIds.length}` : '0 命中'}
              </span>
              {matchIds.length > 1 && (
                <>
                  <button
                    type="button"
                    className="mmx-icon-mini-btn"
                    onClick={() => jumpToMatch(-1)}
                    title="上一个命中"
                    aria-label="上一个命中"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="mmx-icon-mini-btn"
                    onClick={() => jumpToMatch(1)}
                    title="下一个命中"
                    aria-label="下一个命中"
                  >
                    ›
                  </button>
                </>
              )}
              <button
                type="button"
                className="mmx-icon-mini-btn"
                onClick={() => setSearch('')}
                title="清除搜索"
                aria-label="清除搜索"
              >
                ×
              </button>
            </div>
          )}
        </div>

        <div className="mmx-toolbar-actions">
          <div className="mmx-btn-group" role="group" aria-label="展开层级">
            <button
              type="button"
              className={`mmx-tool-btn ${depthMode === 'l1' ? 'active' : ''}`}
              onClick={setLevel1}
            >
              主干 (1级)
            </button>
            <button
              type="button"
              className={`mmx-tool-btn ${depthMode === 'l2' ? 'active' : ''}`}
              onClick={setLevel2}
            >
              展开 2 级
            </button>
            <button
              type="button"
              className={`mmx-tool-btn ${depthMode === 'all' ? 'active' : ''}`}
              onClick={setExpandAll}
            >
              全部展开
            </button>
          </div>

          <button
            type="button"
            className="mmx-tool-btn standalone"
            onClick={() => fitToView(true)}
          >
            适应屏幕
          </button>

          <button
            type="button"
            className={`mmx-tool-btn standalone ${isFullscreen ? 'active' : ''}`}
            onClick={() => setIsFullscreen((v) => !v)}
          >
            {isFullscreen ? '退出全屏' : '全屏导图'}
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`mmx-stage ${isDragging ? 'is-dragging' : ''}`}
        onPointerDown={handleStagePointerDown}
        onClick={(e) => {
          if (performance.now() - lastDragEndRef.current < 80) return;
          if (e.target === stageRef.current || e.target === worldRef.current) {
            setSelectedId(null);
          }
        }}
      >
        {/* Top subtle gesture hint & wheel zoom toggle */}
        <div className="mmx-stage-top-bar">
          <span className="mmx-hint-pill">
            拖拽平移 · 滚轮/双指局部缩放 · 点击节点看精讲 · 双击展开分支
          </span>
          <button
            type="button"
            className={`mmx-wheel-toggle ${wheelZoomDirect ? 'is-active' : ''}`}
            onClick={() => setWheelZoomDirect((v) => !v)}
            title="切换画布内滚轮行为"
          >
            {wheelZoomDirect ? '滚轮：直接缩放' : '滚轮：⌘/Ctrl+缩放'}
          </button>
        </div>

        {/* Transformed Horizontal Tree World */}
        <div ref={worldRef} className="mmx-world">
          <svg
            className="mmx-edges-svg"
            width={layout.worldWidth}
            height={layout.worldHeight}
            aria-hidden="true"
          >
            {layout.edges.map((edge) => {
              const isLit =
                highlightedIds.size > 0 &&
                highlightedIds.has(edge.fromId) &&
                highlightedIds.has(edge.toId);
              const baseWidth = edge.depth === 1 ? 2.4 : edge.depth === 2 ? 1.9 : 1.6;
              return (
                <path
                  key={edge.id}
                  d={edge.path}
                  fill="none"
                  stroke={edge.stroke}
                  strokeWidth={isLit ? baseWidth + 0.9 : baseWidth}
                  strokeOpacity={isLit ? 0.98 : 0.62}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {layout.nodes.map((ln) => {
            const themeVars = {
              '--mm-accent': ln.theme.accent,
              '--mm-border': ln.theme.border,
              '--mm-l1-bg': ln.theme.l1Bg,
              '--mm-ink': ln.theme.ink,
              '--mm-ring': ln.theme.ring,
            } as CSSProperties;

            if (ln.depth === 0) {
              return (
                <div
                  key={ln.id}
                  className="mmx-node is-root"
                  style={{
                    left: ln.x,
                    top: ln.y,
                    width: ln.width,
                    minHeight: ln.height,
                  }}
                  onClick={() => {
                    if (performance.now() - lastDragEndRef.current < 80) return;
                    setSelectedId(null);
                  }}
                  onDoubleClick={() => fitToView(true)}
                >
                  <span className="mmx-root-eyebrow">{subjectLabel(doc.subject)}</span>
                  <div className="mmx-root-title">{doc.title}</div>
                  <div className="mmx-root-sub">
                    <span>{doc.roots.length} 大分支</span>
                    <span>·</span>
                    <span>已掌握 {doneIds.size}/{indexed.totalLeaves}</span>
                  </div>
                </div>
              );
            }

            const node = ln.node!;
            const isDone = doneIds.has(node.id);
            const isSelected = selectedId === node.id;
            const isMatch = matchSet.has(node.id);
            const isActiveMatch = activeMatchId === node.id;
            const hasMeta = Boolean(node.tag || node.note);

            return (
              <div
                key={ln.id}
                className={[
                  'mmx-node',
                  ln.depth === 1 ? 'depth-1' : 'depth-deep',
                  isDone ? 'is-done' : '',
                  isSelected ? 'is-selected' : '',
                  isMatch ? 'is-match' : '',
                  isActiveMatch ? 'is-active-match' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{
                  ...themeVars,
                  left: ln.x,
                  top: ln.y,
                  width: ln.width,
                  minHeight: ln.height,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  const now = performance.now();
                  if (now - lastDragEndRef.current < 80) return;
                  setSelectedId(node.id);
                  if (
                    ln.hasChildren &&
                    lastTapRef.current.id === node.id &&
                    now - lastTapRef.current.time < 320
                  ) {
                    lastTapRef.current = { id: null, time: 0 };
                    toggleExpand(node.id);
                  } else {
                    lastTapRef.current = { id: node.id, time: now };
                  }
                }}
              >
                <div className="mmx-node-main">
                  <button
                    type="button"
                    className={`mmx-check ${isDone ? 'checked' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleDone(node.id);
                    }}
                    title={isDone ? '取消已掌握标记' : '标记为已掌握'}
                    aria-label={isDone ? '取消已掌握标记' : '标记为已掌握'}
                  >
                    {isDone ? '✓' : ''}
                  </button>
                  <span className="mmx-node-title">{node.title}</span>
                </div>

                {hasMeta && (
                  <div className="mmx-node-meta">
                    {node.tag === 'mine' && <span className="mmx-tag mine">原导图</span>}
                    {node.tag === 'enriched' && <span className="mmx-tag enriched">已补全</span>}
                    {node.tag === 'highfreq' && <span className="mmx-tag highfreq">高频必背</span>}
                    {node.note && <span className="mmx-note-cue">精讲</span>}
                  </div>
                )}

                {ln.hasChildren && (
                  <button
                    type="button"
                    className={`mmx-toggle ${ln.isExpanded ? '' : 'is-collapsed'}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExpand(node.id);
                    }}
                    title={
                      ln.isExpanded
                        ? '收起子分支'
                        : `展开 ${ln.childCount} 个子主题`
                    }
                    aria-expanded={ln.isExpanded}
                    aria-label={ln.isExpanded ? '收起子分支' : `展开 ${ln.childCount} 个子主题`}
                  >
                    {ln.isExpanded ? '−' : `+${ln.childCount}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom-left Floating Detail Card */}
        {selectedNode && (
          <aside
            className="mmx-detail-card"
            style={
              {
                '--mm-accent': selectedTheme.accent,
                '--mm-border': selectedTheme.border,
                '--mm-l1-bg': selectedTheme.l1Bg,
              } as CSSProperties
            }
          >
            <div className="mmx-detail-head">
              <div>
                {selectedBreadcrumb && (
                  <div className="mmx-detail-crumb">{selectedBreadcrumb}</div>
                )}
                <div className="mmx-detail-title-row">
                  <h3 className="mmx-detail-title">{selectedNode.title}</h3>
                  {selectedNode.tag === 'mine' && <span className="mmx-tag mine">原导图</span>}
                  {selectedNode.tag === 'enriched' && <span className="mmx-tag enriched">已补全</span>}
                  {selectedNode.tag === 'highfreq' && <span className="mmx-tag highfreq">高频必背</span>}
                </div>
              </div>
              <button
                type="button"
                className="mmx-detail-close"
                onClick={() => setSelectedId(null)}
                aria-label="关闭详情浮卡"
              >
                ×
              </button>
            </div>

            <div className="mmx-detail-body">
              {selectedNode.note ? (
                <p>{selectedNode.note}</p>
              ) : (
                <p className="mmx-detail-empty">
                  {selectedNode.children?.length
                    ? `该分支包含 ${selectedNode.children.length} 个子主题，可点击右侧按钮或双击节点展开学习。`
                    : '该要点为记忆叶节点，掌握后可点击下方按钮打卡。'}
                </p>
              )}
            </div>

            <div className="mmx-detail-actions">
              <button
                type="button"
                className={`mmx-detail-btn ${doneIds.has(selectedNode.id) ? 'done' : ''}`}
                onClick={() => toggleDone(selectedNode.id)}
              >
                {doneIds.has(selectedNode.id) ? '✓ 已掌握' : '标记已掌握'}
              </button>
              <button
                type="button"
                className="mmx-detail-btn"
                onClick={() => focusNodeById(selectedNode.id, 1.25, true)}
              >
                居中放大
              </button>
              {selectedNode.children && selectedNode.children.length > 0 && (
                <button
                  type="button"
                  className="mmx-detail-btn"
                  onClick={() => toggleExpand(selectedNode.id)}
                >
                  {expanded.has(selectedNode.id) ? '收起分支' : `展开分支 (+${selectedNode.children.length})`}
                </button>
              )}
            </div>
          </aside>
        )}

        {/* Bottom-right Zoom & Fit Controls */}
        <div className="mmx-controls" role="toolbar" aria-label="画布缩放与视图控制">
          <button
            type="button"
            className="mmx-ctrl-btn"
            onClick={() => zoomByStep(1 / 1.2)}
            title="缩小"
            aria-label="缩小"
          >
            −
          </button>
          <button
            type="button"
            className="mmx-ctrl-btn zoom-pct"
            onClick={resetZoom100}
            title="重置为 100%"
            aria-label="重置缩放为 100%"
          >
            <span ref={zoomTextRef}>{zoomPercent}%</span>
          </button>
          <button
            type="button"
            className="mmx-ctrl-btn"
            onClick={() => zoomByStep(1.2)}
            title="放大"
            aria-label="放大"
          >
            +
          </button>
          <span className="mmx-ctrl-sep" aria-hidden="true" />
          <button
            type="button"
            className="mmx-ctrl-btn"
            onClick={() => fitToView(true)}
            title="适应全图"
          >
            适应全图
          </button>
          <button
            type="button"
            className="mmx-ctrl-btn"
            onClick={focusRoot}
            title="聚焦根节点"
          >
            根节点
          </button>
        </div>
      </div>
    </section>
  );
}
