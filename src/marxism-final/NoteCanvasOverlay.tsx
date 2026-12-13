import { useCallback, useEffect, useRef } from 'react';
import type { NormalizedPoint, NoteStroke, NoteTool } from './types';

interface NoteCanvasOverlayProps {
  tool: NoteTool;
  color: string;
  strokeWidth: number;
  strokes: NoteStroke[];
  onChangeStrokes: (next: NoteStroke[]) => void;
}

function drawSingleStroke(
  ctx: CanvasRenderingContext2D,
  stroke: NoteStroke,
  width: number,
  height: number
) {
  if (stroke.points.length === 0) return;
  const scale = Math.max(0.75, Math.min(1.4, width / 780));
  const lineWidth = stroke.size * scale;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = lineWidth;

  if (stroke.tool === 'highlighter') {
    ctx.globalAlpha = 0.34;
    ctx.lineCap = 'butt';
  } else {
    ctx.globalAlpha = 0.92;
  }

  const pts = stroke.points;
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x * width, pts[0].y * height, lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x * width, pts[0].y * height);
  for (let i = 1; i < pts.length - 1; i++) {
    const cx = pts[i].x * width;
    const cy = pts[i].y * height;
    const nx = (pts[i].x + pts[i + 1].x) * 0.5 * width;
    const ny = (pts[i].y + pts[i + 1].y) * 0.5 * height;
    ctx.quadraticCurveTo(cx, cy, nx, ny);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x * width, last.y * height);
  ctx.stroke();
  ctx.restore();
}

function distToSegmentSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return (px - x1) ** 2 + (py - y1) ** 2;
  let t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  const nx = x1 + t * dx;
  const ny = y1 + t * dy;
  return (px - nx) ** 2 + (py - ny) ** 2;
}

function hitTestStroke(
  stroke: NoteStroke,
  px: number,
  py: number,
  width: number,
  height: number,
  eraserRadius: number
): boolean {
  const threshold = (eraserRadius + stroke.size * 0.65) ** 2;
  const pts = stroke.points;
  if (pts.length === 1) {
    const dx = pts[0].x * width - px;
    const dy = pts[0].y * height - py;
    return dx * dx + dy * dy <= threshold;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const d2 = distToSegmentSq(
      px,
      py,
      pts[i].x * width,
      pts[i].y * height,
      pts[i + 1].x * width,
      pts[i + 1].y * height
    );
    if (d2 <= threshold) return true;
  }
  return false;
}

export function NoteCanvasOverlay({
  tool,
  color,
  strokeWidth,
  strokes,
  onChangeStrokes,
}: NoteCanvasOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<NoteStroke | null>(null);
  const isDrawingRef = useRef(false);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const redraw = useCallback((draft: NoteStroke | null = null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Draw highlighter strokes first so pen ink stays crisp on top
    const all = draft ? [...strokesRef.current, draft] : strokesRef.current;
    for (const s of all) {
      if (s.tool === 'highlighter') drawSingleStroke(ctx, s, rect.width, rect.height);
    }
    for (const s of all) {
      if (s.tool === 'pen') drawSingleStroke(ctx, s, rect.width, rect.height);
    }
  }, []);

  useEffect(() => {
    redraw(activeStrokeRef.current);
  }, [strokes, redraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      redraw(activeStrokeRef.current);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): { norm: NormalizedPoint; px: number; py: number; w: number; h: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    return {
      norm: {
        x: Math.max(0, Math.min(1, px / rect.width)),
        y: Math.max(0, Math.min(1, py / rect.height)),
      },
      px,
      py,
      w: rect.width,
      h: rect.height,
    };
  };

  const eraseAt = (px: number, py: number, w: number, h: number) => {
    const current = strokesRef.current;
    if (current.length === 0) return;
    const filtered = current.filter((s) => !hitTestStroke(s, px, py, w, h, 14));
    if (filtered.length !== current.length) {
      onChangeStrokes(filtered);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'choice') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pt = getPoint(e);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (tool === 'eraser') {
      eraseAt(pt.px, pt.py, pt.w, pt.h);
      return;
    }

    const newStroke: NoteStroke = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tool,
      color,
      size: strokeWidth,
      points: [pt.norm],
    };
    activeStrokeRef.current = newStroke;
    redraw(newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || tool === 'choice') return;
    const pt = getPoint(e);
    if (!pt) return;

    if (tool === 'eraser') {
      eraseAt(pt.px, pt.py, pt.w, pt.h);
      return;
    }

    const cur = activeStrokeRef.current;
    if (!cur) return;
    const last = cur.points[cur.points.length - 1];
    // Skip tiny sub-pixel jitter
    if (last && Math.hypot((pt.norm.x - last.x) * pt.w, (pt.norm.y - last.y) * pt.h) < 1.8) {
      return;
    }
    cur.points.push(pt.norm);
    redraw(cur);
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeStrokeRef.current) {
      const committed = activeStrokeRef.current;
      activeStrokeRef.current = null;
      onChangeStrokes([...strokesRef.current, committed]);
    }
  };

  const interactive = tool !== 'choice';

  return (
    <canvas
      ref={canvasRef}
      className={`mf-note-canvas ${interactive ? `is-drawing tool-${tool}` : 'is-passthrough'}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      aria-label="题目手写与荧光笔批注层"
    />
  );
}
