import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Star,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { DictResult, SentenceItem } from '../types';
import { DictPopover } from './DictPopover';
import { renderHighlightedSentence } from './SentenceCollectModal';

interface SentenceBookViewProps {
  onBack: () => void;
  onOpenExam: (year: number) => void;
  onToast: (msg: string) => void;
  onDataChanged: () => void;
}

export const SentenceBookView: React.FC<SentenceBookViewProps> = ({
  onBack,
  onOpenExam,
  onToast,
  onDataChanged,
}) => {
  const [items, setItems] = useState<SentenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unmastered' | 'mastered' | 'starred'>('all');
  const [search, setSearch] = useState('');
  const [revealedTrans, setRevealedTrans] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Allow clicking words inside long sentences too!
  const [dictPop, setDictPop] = useState<{ data: DictResult | null; loading: boolean; rect: DOMRect | null }>({
    data: null,
    loading: false,
    rect: null,
  });

  useEffect(() => {
    setLoading(true);
    api.getSentences().then((res) => {
      setItems(res.items);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const years = useMemo(() => {
    const s = new Set<number>();
    items.forEach((i) => { if (i.year) s.add(i.year); });
    return [...s].sort((a, b) => a - b);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (filterYear !== 'all' && String(it.year) !== filterYear) return false;
      if (filterStatus === 'unmastered' && it.mastered) return false;
      if (filterStatus === 'mastered' && !it.mastered) return false;
      if (filterStatus === 'starred' && !it.starred) return false;
      if (q) {
        const hay = `${it.sentence} ${it.note} ${it.sectionLabel} ${it.paragraphTranslation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterYear, filterStatus, search]);

  const handleToggleMastered = async (it: SentenceItem) => {
    const res = await api.updateSentence(it.id, { mastered: !it.mastered });
    setItems((prev) => prev.map((x) => (x.id === it.id ? res.item : x)));
  };

  const handleToggleStar = async (it: SentenceItem) => {
    const res = await api.updateSentence(it.id, { starred: !it.starred });
    setItems((prev) => prev.map((x) => (x.id === it.id ? res.item : x)));
  };

  const handleSaveNote = async (id: string) => {
    const res = await api.updateSentence(id, { note: noteDraft });
    setItems((prev) => prev.map((x) => (x.id === id ? res.item : x)));
    setEditingId(null);
    onToast('已保存长难句语法批注');
  };

  const handleDelete = async (id: string) => {
    await api.deleteSentence(id);
    setItems((prev) => prev.filter((x) => x.id !== id));
    onDataChanged();
    onToast('已从长难句精析本移出');
  };

  const handleDoubleClickWord = async (e: React.MouseEvent, item: SentenceItem) => {
    const sel = window.getSelection()?.toString().trim() || '';
    if (!/^[A-Za-z][A-Za-z'-]{1,25}$/.test(sel)) return;
    const rect = window.getSelection()?.getRangeAt(0)?.getBoundingClientRect() || (e.currentTarget as HTMLElement).getBoundingClientRect();
    setDictPop({ data: null, loading: true, rect });
    try {
      const saved = await api.saveVocab({
        word: sel.toLowerCase(),
        displayWord: sel,
        year: item.year || undefined,
        sectionLabel: `${item.sectionLabel}（长难句本）`,
        sentence: item.sentence,
      });
      setDictPop({ data: saved.dict, loading: false, rect });
      onDataChanged();
    } catch {
      setDictPop({ data: null, loading: false, rect: null });
    }
  };

  const masteredCount = items.filter((i) => i.mastered).length;

  return (
    <div className="app-container">
      <header className="subpage-header">
        <div className="subpage-title-group">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <div>
            <h1 className="subpage-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BookOpen size={24} color="var(--emerald)" />
              长难句精析本
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>
              已收藏 {items.length} 句 · 已攻克 {masteredCount} 句 · 自动句法结构标亮 + 30年名师拆解步骤（双击任意单词可直接查考研词义）
            </div>
          </div>
        </div>
      </header>

      <div className="filter-bar">
        {(
          [
            ['all', `全部 (${items.length})`],
            ['unmastered', `待攻克 (${items.length - masteredCount})`],
            ['mastered', `已攻克 (${masteredCount})`],
            ['starred', `⭐ 重点 (${items.filter((i) => i.starred).length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`filter-pill ${filterStatus === k ? 'active' : ''}`}
            onClick={() => setFilterStatus(k)}
          >
            {label}
          </button>
        ))}

        {years.length > 0 && (
          <select
            className="search-input"
            style={{ minWidth: '120px' }}
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
          >
            <option value="all">全部年份</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>{y} 年真题</option>
            ))}
          </select>
        )}

        <input
          type="search"
          className="search-input"
          placeholder="搜索句子内容或笔记..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: 'var(--ink-muted)' }}>正在打开长难句精析本...</div>
      ) : filtered.length === 0 ? (
        <div className="notebook-card" style={{ textAlign: 'center', padding: '52px 24px', color: 'var(--ink-muted)' }}>
          <BookOpen size={36} style={{ opacity: 0.35, marginBottom: '10px' }} />
          <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink-secondary)' }}>
            {items.length === 0 ? '长难句本还是空的' : '没有符合当前筛选条件的长难句'}
          </div>
          <p style={{ fontSize: '13.5px', maxWidth: '480px', margin: '8px auto 18px' }}>
            在真题卷顶部切换“选句收藏”模式（快捷键 S），点击任意句子即可自动完成从句与逻辑标亮并收入此本；或在查词模式点击句尾小书签一键收藏。
          </p>
          <button type="button" className="icon-btn emerald" onClick={onBack}>
            回书架挑选真题精读收藏
          </button>
        </div>
      ) : (
        filtered.map((it) => {
          const showZh = Boolean(revealedTrans[it.id]);
          return (
            <div key={it.id} className="notebook-card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '7px' }}>
                  {it.year && (
                    <span className="section-cn-tag">
                      {it.year}年 · {it.sectionLabel || '真题'}
                      {it.paragraphIndex !== null ? ` · 第${it.paragraphIndex + 1}段` : ''}
                    </span>
                  )}
                  <span className="kaoyan-tag pos">{it.analysis.wordCount} 词</span>
                  <span className="kaoyan-tag highfreq">
                    难度 {'★'.repeat(it.analysis.difficulty)}{'☆'.repeat(5 - it.analysis.difficulty)}
                  </span>
                  {it.analysis.features.map((f) => (
                    <span
                      key={f.type}
                      className="kaoyan-tag"
                      style={{ background: `${f.color}18`, color: f.color, border: `1px solid ${f.color}44` }}
                    >
                      {f.label}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '6px' }}>
                  {it.year && (
                    <button type="button" className="icon-btn" style={{ padding: '4px 9px', fontSize: '12px' }} onClick={() => onOpenExam(it.year!)}>
                      <ExternalLink size={12} /> 回原卷
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ padding: '4px 8px', color: it.starred ? 'var(--brass-dark)' : undefined }}
                    onClick={() => handleToggleStar(it)}
                  >
                    <Star size={14} fill={it.starred ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className={`icon-btn ${it.mastered ? 'emerald' : ''}`}
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                    onClick={() => handleToggleMastered(it)}
                  >
                    <CheckCircle2 size={13} /> {it.mastered ? '已攻克' : '标为攻克'}
                  </button>
                  <button type="button" className="icon-btn danger" style={{ padding: '4px 8px' }} onClick={() => handleDelete(it.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Syntax-highlighted original English sentence */}
              <div
                onDoubleClick={(e) => handleDoubleClickWord(e, it)}
                style={{
                  background: '#fffdf8',
                  border: '1px solid var(--paper-border)',
                  borderRadius: '10px',
                  padding: '15px 18px',
                  fontFamily: 'var(--font-serif-en)',
                  fontSize: '18px',
                  lineHeight: 1.85,
                  marginBottom: '12px',
                }}
                title="双击句中任意英文单词可查询考研词义"
              >
                {renderHighlightedSentence(it.sentence, it.analysis)}
              </div>

              {/* Step-by-step Kaoyan dissection */}
              <div className="dict-sub-block" style={{ marginTop: 0 }}>
                <strong style={{ color: 'var(--emerald)' }}>30年名师长难句拆解思路：</strong>
                <ul style={{ margin: '5px 0 0', paddingLeft: '18px', lineHeight: 1.7 }}>
                  {it.analysis.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                  {it.analysis.features.slice(0, 2).map((f) => (
                    <li key={f.type}>
                      <strong style={{ color: f.color }}>{f.label}</strong>（{f.matches.slice(0, 3).join(' / ')}）：{f.tip}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Toggleable Reference Translation for self-practice */}
              {it.paragraphTranslation && (
                <div style={{ marginTop: '10px' }}>
                  <button
                    type="button"
                    className={`trans-toggle-btn ${showZh ? 'active' : ''}`}
                    style={{ padding: '4px 11px', fontSize: '12px' }}
                    onClick={() => setRevealedTrans((p) => ({ ...p, [it.id]: !p[it.id] }))}
                  >
                    {showZh ? <EyeOff size={13} /> : <Eye size={13} />}
                    {showZh ? '隐藏所在段参考译文' : '对照所在段参考译文（建议先口译）'}
                  </button>
                  {showZh && (
                    <div className="para-zh" style={{ margin: '8px 0 0 0' }}>
                      {it.paragraphTranslation}
                    </div>
                  )}
                </div>
              )}

              {/* Personal grammar note */}
              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed var(--paper-border-strong)' }}>
                {editingId === it.id ? (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      className="search-input"
                      style={{ flex: 1, borderRadius: '8px' }}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="记录你的主干拆分、翻译技巧或错题关联..."
                    />
                    <button type="button" className="icon-btn primary" onClick={() => handleSaveNote(it.id)}>
                      保存批注
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    style={{ border: 'none', background: 'transparent', fontSize: '13px', color: 'var(--ink-secondary)', padding: 0, textAlign: 'left' }}
                    onClick={() => {
                      setEditingId(it.id);
                      setNoteDraft(it.note || '');
                    }}
                  >
                    {it.note ? `📝 我的语法笔记：${it.note}` : '+ 添加个人语法与翻译批注'}
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}

      <DictPopover
        data={dictPop.data}
        loading={dictPop.loading}
        anchorRect={dictPop.rect}
        onClose={() => setDictPop((p) => ({ ...p, rect: null }))}
      />
    </div>
  );
};
