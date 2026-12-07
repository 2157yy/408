import React, { memo, useEffect, useState } from 'react';
import { Clock, Pause, Play } from 'lucide-react';

interface ExamTimerProps {
  initialSeconds: number;
  resetNonce: number;
  paused?: boolean;
  secondsRef: React.MutableRefObject<number>;
}

function formatTimer(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Self-contained 1-second timer component.
 * Keeps its own tick state so ticking every second NEVER re-renders ExamView's
 * 8,000+ DOM nodes on mobile phones or older iPads!
 */
export const ExamTimer = memo(function ExamTimer({
  initialSeconds,
  resetNonce,
  paused = false,
  secondsRef,
}: ExamTimerProps) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    setSeconds(initialSeconds);
    secondsRef.current = initialSeconds;
    setRunning(true);
  }, [initialSeconds, resetNonce, secondsRef]);

  useEffect(() => {
    if (!running || paused) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        const next = prev + 1;
        secondsRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, paused, secondsRef]);

  return (
    <button
      type="button"
      className="icon-btn"
      style={{ padding: '5px 10px', fontVariantNumeric: 'tabular-nums' }}
      onClick={() => setRunning((r) => !r)}
      title="点击暂停/继续计时"
    >
      <Clock size={14} />
      {formatTimer(seconds)}
      {running ? <Pause size={12} /> : <Play size={12} />}
    </button>
  );
});
