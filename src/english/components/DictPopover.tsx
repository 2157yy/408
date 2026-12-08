import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Flame,
  Link2,
  PlusCircle,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { DictResult, MatchedPhrase } from '../types';

interface DictPopoverProps {
  data: DictResult | null;
  loading: boolean;
  anchorRect: DOMRect | null;
  contextSentence?: string;
  starred?: boolean;
  savedVocabSet?: Set<string>;
  onClose: () => void;
  onToggleStar?: () => void;
  onCollectSentence?: () => void;
  onSaveMatchedPhrase?: (phrase: MatchedPhrase) => void;
  onSaveCurrentEntry?: () => void;
}

export function speakWord(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word.replace(/\.\.\./g, ' '));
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
  savedVocabSet,
  onClose,
  onToggleStar,
  onCollectSentence,
  onSaveMatchedPhrase,
  onSaveCurrentEntry,
}) => {
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 120, left: 120 });

  useLayoutEffect(() => {
    if (!anchorRect) return;
    const popW = popRef.current?.offsetWidth || 380;
    const popH = popRef.current?.offsetHeight || 310;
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

  const matchedPhrases = data?.matchedPhrases || [];
  const isCurrentSaved = Boolean(data?.inVocab || (data?.lemma && savedVocabSet?.has(data.lemma)));

  return (
    <div ref={popRef} className="dict-popover" style={{ top: pos.top, left: pos.left }}>
      {loading || !data ? (
        <div style={{ padding: '12px 0', color: 'var(--ink-muted)', fontSize: '13.5px' }}>
          正在检索考研大纲词库与词组搭配…
        </div>
      ) : (
        <>
          {/* ==================== PLAN A: CONTEXT-DETECTED PHRASE BANNER ==================== */}
          {!data.isPhrase && matchedPhrases.length > 0 && (
            <div className="dict-phrase-banner">
              <div className="dict-phrase-banner-title">
                <Link2 size={13} />
                <span>当前语境命中考研词组（不与单词冲突）</span>
              </div>
              {matchedPhrases.map((mp) => {
                const phraseSaved = Boolean(mp.inVocab || savedVocabSet?.has(mp.phrase));
                return (
                  <div key={mp.phrase} className="dict-phrase-item">
                    <div className="dict-phrase-item-top">
                      <div>
                        <span className="dict-phrase-head">{mp.phrase}</span>
                        {mp.surface.toLowerCase() !== mp.phrase.toLowerCase() && (
                          <span className="dict-phrase-surface">文中：{mp.surface}</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexShrink: 0 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ padding: '3px 6px' }}
                          onClick={() => speakWord(mp.phrase)}
                          title="朗读词组"
                        >
                          <Volume2 size={13} />
                        </button>
                        {onSaveMatchedPhrase && (
                          <button
                            type="button"
                            className={`dict-phrase-save-btn ${phraseSaved ? 'saved' : ''}`}
                            onClick={() => onSaveMatchedPhrase(mp)}
                          >
                            {phraseSaved ? (
                              <>
                                <CheckCircle2 size={12} /> 已存词组
                              </>
                            ) : (
                              <>
                                <PlusCircle size={12} /> 收藏词组
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="dict-phrase-meaning">
                      <span className="kaoyan-tag phrase">{mp.group}</span>
                      <span>{mp.meaning}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== PRIMARY WORD OR SELECTED PHRASE CARD ==================== */}
          <div className="dict-header">
            <div style={{ minWidth: 0 }}>
              <div className="dict-word" style={data.isPhrase ? { fontSize: '20px', lineHeight: 1.28 } : undefined}>
                {data.displayWord || data.word}
              </div>
              {data.lemma && data.lemma !== (data.displayWord || data.word).toLowerCase() && (
                <div className="dict-lemma-note">{data.isPhrase ? '标准词组：' : '原型：'}{data.lemma}</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
              <button
                type="button"
                className="icon-btn"
                style={{ padding: '5px 8px' }}
                onClick={() => speakWord(data.isPhrase ? data.displayWord || data.word : data.lemma || data.word)}
                title="朗读发音"
              >
                <Volume2 size={15} />
              </button>
              {onToggleStar && isCurrentSaved && (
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
            {data.isPhrase ? (
              <span className="kaoyan-tag phrase">
                <Link2 size={11} /> {data.phraseGroup || '考研词组'}
              </span>
            ) : (
              data.pos && <span className="kaoyan-tag pos">{data.pos}</span>
            )}
            {data.isHighFreq && (
              <span className="kaoyan-tag highfreq">
                <Flame size={11} /> {data.isPhrase ? '高频词组' : `考研高频词${data.freqGroup ? ` · ${data.freqGroup}` : ''}`}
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

          {/* Constituent word breakdown for free multi-word phrases (Plan B) */}
          {data.isPhrase && data.parts && data.parts.length > 0 && (
            <div className="dict-parts-box">
              <div className="dict-parts-title">逐词考研义拆解：</div>
              {data.parts.map((pt, idx) => (
                <div key={`${pt.word}-${idx}`} className="dict-part-row">
                  <strong>{pt.displayWord || pt.word}</strong>
                  <span>{pt.pos ? `[${pt.pos}] ` : ''}{pt.kaoyanCore || pt.meaning}</span>
                </div>
              ))}
            </div>
          )}

          {/* Sub-phrases contained inside a free multi-word selection */}
          {data.isPhrase && matchedPhrases.length > 0 && (
            <div className="dict-sub-block">
              <strong>内含固定词组：</strong>
              {matchedPhrases.map((mp) => (
                <div key={mp.phrase} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                  <span>
                    <strong style={{ fontFamily: 'var(--font-serif-en)' }}>{mp.phrase}</strong>：{mp.meaning}
                  </span>
                  {onSaveMatchedPhrase && (
                    <button
                      type="button"
                      className={`dict-phrase-save-btn ${mp.inVocab || savedVocabSet?.has(mp.phrase) ? 'saved' : ''}`}
                      onClick={() => onSaveMatchedPhrase(mp)}
                    >
                      {mp.inVocab || savedVocabSet?.has(mp.phrase) ? '已存' : '+ 收藏'}
                    </button>
                  )}
                </div>
              ))}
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
              <strong style={{ color: 'var(--navy)' }}>{data.isPhrase ? '用法提示：' : '考研考点 / 搭配：'}</strong>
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

          {!matchedPhrases.length && data.phrases && data.phrases.length > 0 && (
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
            {isCurrentSaved ? (
              <span style={{ color: 'var(--emerald)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                <CheckCircle2 size={14} /> 已收入生词本
              </span>
            ) : onSaveCurrentEntry ? (
              <button
                type="button"
                className="icon-btn primary"
                style={{ padding: '4px 10px', fontSize: '12px' }}
                onClick={onSaveCurrentEntry}
              >
                <PlusCircle size={13} /> {data.isPhrase ? '收藏短语到生词本' : '也收藏此单词'}
              </button>
            ) : (
              <span style={{ color: 'var(--ink-muted)' }}>点击上方可一键收藏词组</span>
            )}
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
