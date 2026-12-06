import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle, BookmarkPlus, CheckCircle2, Flame, Sparkles, Star, Volume2, X } from 'lucide-react';
import type { DictResult } from '../types';

interface DictPopoverProps {
  data: DictResult | null;
  loading: boolean;
  anchorRect: DOMRect | null;
  contextSentence?: string;
  starred?: boolean;
  onClose: () => void;
  onToggleStar?: () => void;
  onCollectSentence?: () => void;
}

export function speakWord(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}

export const DictPopover: React.FC<DictPopoverProps> = ({
  data,
  loading,
  anchorRect,
  contextSentence,
  starred,
  onClose,
  onToggleStar,
  onCollectSentence,
}) => {
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 120, left: 120 });

  useLayoutEffect(() => {
    if (!anchorRect) return;
    const popW = popRef.current?.offsetWidth || 360;
    const popH = popRef.current?.offsetHeight || 280;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchorRect.left + anchorRect.width / 2 - popW / 2;
    left = Math.max(12, Math.min(vw - popW - 12, left));

    let top = anchorRect.bottom + 10;
    if (top + popH > vh - 16 && anchorRect.top - popH - 10 > 12) {
      top = anchorRect.top - popH - 10;
    } else {
      top = Math.max(12, Math.min(vh - popH - 12, top));
    }
    setPos({ top, left });
  }, [anchorRect, data, loading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onClickOut = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    const timer = setTimeout(() => window.addEventListener('mousedown', onClickOut), 0);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOut);
    };
  }, [onClose]);

  if (!anchorRect) return null;

  return (
    <div ref={popRef} className="dict-popover" style={{ top: pos.top, left: pos.left }}>
      {loading || !data ? (
        <div style={{ padding: '12px 0', color: 'var(--ink-muted)', fontSize: '13.5px' }}>
          正在检索考研大纲词库...
        </div>
      ) : (
        <>
          <div className="dict-header">
            <div>
              <div className="dict-word">{data.displayWord || data.word}</div>
              {data.lemma && data.lemma !== (data.displayWord || data.word).toLowerCase() && (
                <div className="dict-lemma-note">原型：{data.lemma}</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                type="button"
                className="icon-btn"
                style={{ padding: '5px 8px' }}
                onClick={() => speakWord(data.lemma || data.word)}
                title="朗读发音"
              >
                <Volume2 size={15} />
              </button>
              {onToggleStar && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ padding: '5px 8px', color: starred ? 'var(--brass-dark)' : undefined }}
                  onClick={onToggleStar}
                  title={starred ? '取消标星' : '标记重点生词'}
                >
                  <Star size={15} fill={starred ? 'currentColor' : 'none'} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                style={{ padding: '5px 7px' }}
                onClick={onClose}
                aria-label="关闭释义"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="dict-badges">
            {data.pos && <span className="kaoyan-tag pos">{data.pos}</span>}
            {data.isHighFreq && (
              <span className="kaoyan-tag highfreq">
                <Flame size={11} /> 考研高频词{data.freqGroup ? ` · ${data.freqGroup}` : ''}
              </span>
            )}
            {data.secondaryTrap && (
              <span className="kaoyan-tag trap">
                <AlertTriangle size={11} /> 熟词僻义警示
              </span>
            )}
            {data.logicRole && (
              <span className="kaoyan-tag logic">逻辑词 · {data.logicRole.relation}</span>
            )}
            {data.attitudeRole && (
              <span className="kaoyan-tag logic">态度词 · {data.attitudeRole}</span>
            )}
          </div>

          <div className="dict-meaning">
            {data.kaoyanCore ? `${data.kaoyanCore}` : data.meaning}
          </div>
          {data.kaoyanCore && data.meaning && data.meaning !== data.kaoyanCore && (
            <div style={{ fontSize: '12.5px', color: 'var(--ink-secondary)', marginBottom: '4px' }}>
              大纲扩展义：{data.meaning}
            </div>
          )}

          {data.secondaryTrap && (
            <div className="dict-trap-box">
              <strong>⚠️ 考研熟词僻义：</strong>常见义“{data.secondaryTrap.common}” → 考研常考
              <strong>【{data.secondaryTrap.kaoyan}】</strong>
              <div style={{ marginTop: '3px', fontFamily: 'var(--font-serif-en)', opacity: 0.9 }}>
                e.g. {data.secondaryTrap.example}
              </div>
            </div>
          )}

          {(data.collocation || data.tip) && (
            <div className="dict-sub-block">
              <strong style={{ color: 'var(--navy)' }}>考研考点 / 搭配：</strong>
              {data.collocation || data.tip}
            </div>
          )}

          {data.synonyms && data.synonyms.length > 0 && (
            <div className="dict-sub-block">
              <strong style={{ color: 'var(--emerald)' }}>
                <Sparkles size={12} style={{ verticalAlign: '-2px', marginRight: '3px' }} />
                真题同义替换（{data.synonyms[0].concept}）：
              </strong>
              <div style={{ fontFamily: 'var(--font-serif-en)', marginTop: '2px' }}>
                {data.synonyms[0].words.join(' / ')}
              </div>
            </div>
          )}

          {data.phrases && data.phrases.length > 0 && (
            <div className="dict-sub-block">
              <strong>常考词组：</strong>
              {data.phrases.slice(0, 2).map((p) => (
                <div key={p.phrase}>
                  <span style={{ fontFamily: 'var(--font-serif-en)', fontWeight: 600 }}>{p.phrase}</span>：{p.meaning}
                </div>
              ))}
            </div>
          )}

          <div className="dict-footer">
            <span style={{ color: 'var(--emerald)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
              <CheckCircle2 size={14} /> 已自动收入生词本
            </span>
            {contextSentence && onCollectSentence && (
              <button
                type="button"
                className="icon-btn"
                style={{ padding: '4px 9px', fontSize: '12px', color: 'var(--emerald)', borderColor: 'var(--emerald)' }}
                onClick={onCollectSentence}
              >
                <BookmarkPlus size={13} /> 收藏所在句
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
