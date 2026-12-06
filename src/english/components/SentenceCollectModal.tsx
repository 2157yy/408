import React, { useEffect, useState } from 'react';
import { BookmarkCheck, BookmarkPlus, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import type { SentenceAnalysis } from '../types';

interface SentenceCollectModalProps {
  sentence: string;
  year: number;
  sectionId: string;
  sectionLabel: string;
  paragraphIndex: number;
  paragraphTranslation: string;
  translationUnlocked: boolean;
  alreadyCollected: boolean;
  onClose: () => void;
  onSaved: (sentence: string) => void;
}

export function renderHighlightedSentence(sentence: string, analysis?: SentenceAnalysis | null) {
  if (!analysis || !analysis.highlights || analysis.highlights.length === 0) {
    return <span>{sentence}</span>;
  }
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  analysis.highlights.forEach((h, idx) => {
    if (h.start > cursor) {
      nodes.push(<span key={`t-${idx}`}>{sentence.slice(cursor, h.start)}</span>);
    }
    nodes.push(
      <mark
        key={`h-${idx}`}
        style={{
          background: `${h.color}1c`,
          color: h.color,
          borderBottom: `2px solid ${h.color}`,
          borderRadius: '3px',
          padding: '0 3px',
          fontWeight: 600,
        }}
        title={h.label}
      >
        {sentence.slice(h.start, h.end)}
      </mark>
    );
    cursor = h.end;
  });
  if (cursor < sentence.length) {
    nodes.push(<span key="tail">{sentence.slice(cursor)}</span>);
  }
  return <>{nodes}</>;
}

export const SentenceCollectModal: React.FC<SentenceCollectModalProps> = ({
  sentence,
  year,
  sectionId,
  sectionLabel,
  paragraphIndex,
  paragraphTranslation,
  translationUnlocked,
  alreadyCollected,
  onClose,
  onSaved,
}) => {
  const [analysis, setAnalysis] = useState<SentenceAnalysis | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    api.analyzeSentence(sentence).then((res) => {
      if (alive) setAnalysis(res.analysis);
    }).catch(() => {});
    return () => { alive = false; };
  }, [sentence]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.saveSentence({
        sentence,
        year,
        sectionId,
        sectionLabel,
        paragraphIndex,
        paragraphTranslation,
        note,
      });
      onSaved(sentence);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} color="var(--emerald)" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-serif-cn)', fontSize: '19px' }}>
              长难句精析与收藏
            </h3>
            <span className="section-cn-tag">
              {year}年 · {sectionLabel} · 第{paragraphIndex + 1}段
            </span>
          </div>
          <button type="button" className="icon-btn" style={{ padding: '5px 8px' }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            background: '#fffdf8',
            border: '1px solid var(--paper-border-strong)',
            borderRadius: '10px',
            padding: '16px 18px',
            fontFamily: 'var(--font-serif-en)',
            fontSize: '17.5px',
            lineHeight: 1.8,
            marginBottom: '14px',
          }}
        >
          {renderHighlightedSentence(sentence, analysis)}
        </div>

        {analysis && (
          <div style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
              <span className="kaoyan-tag pos">词数：{analysis.wordCount} 词</span>
              <span className="kaoyan-tag highfreq">
                考研难度：{'★'.repeat(analysis.difficulty)}{'☆'.repeat(5 - analysis.difficulty)}
              </span>
              {analysis.features.map((f) => (
                <span
                  key={f.type}
                  className="kaoyan-tag"
                  style={{ background: `${f.color}18`, color: f.color, border: `1px solid ${f.color}44` }}
                >
                  {f.label}
                </span>
              ))}
            </div>

            <div className="dict-sub-block" style={{ marginTop: 0 }}>
              <strong style={{ color: 'var(--emerald)' }}>30年名师拆解步骤：</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: '18px', lineHeight: 1.7 }}>
                {analysis.steps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {translationUnlocked && paragraphTranslation && (
          <div className="para-zh" style={{ margin: '0 0 14px 0' }}>
            <strong>所在段落参考译文：</strong>
            {paragraphTranslation}
          </div>
        )}

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px', color: 'var(--ink-secondary)' }}>
            个人语法/翻译批注（可选，将同步保存至《长难句精析本》）：
          </label>
          <textarea
            className="subjective-textarea"
            style={{ minHeight: '76px', fontFamily: 'var(--font-sans)', fontSize: '13.5px' }}
            placeholder="例：注意 which 引导非限定性定语从句修饰前面整句话；while 表让步翻译为“尽管”..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="icon-btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="icon-btn emerald" disabled={saving} onClick={handleSave}>
            {alreadyCollected ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}
            {saving ? '保存中...' : alreadyCollected ? '更新长难句本批注' : '收入《长难句精析本》'}
          </button>
        </div>
      </div>
    </div>
  );
};
