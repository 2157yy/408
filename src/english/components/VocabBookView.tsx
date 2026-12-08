import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  ExternalLink,
  Flame,
  Layers,
  List,
  RotateCw,
  SkipForward,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import type { VocabItem } from '../types';
import { speakWord } from './DictPopover';

interface VocabBookViewProps {
  onBack: () => void;
  onOpenExam: (year: number) => void;
  onToast: (msg: string) => void;
  onDataChanged: () => void;
}

type VocabFilter = 'all' | 'unmastered' | 'mastered' | 'phrase' | 'trap' | 'highfreq' | 'starred';

export const VocabBookView: React.FC<VocabBookViewProps> = ({
  onBack,
  onOpenExam,
  onToast,
  onDataChanged,
}) => {
  const [items, setItems] = useState<VocabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<VocabFilter>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'flashcard'>('list');

  // Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Inline note editing
  const [editingNoteWord, setEditingNoteWord] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getVocab();
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (filter === 'unmastered' && it.mastery === 'mastered') return false;
      if (filter === 'mastered' && it.mastery !== 'mastered') return false;
      if (filter === 'phrase' && it.pos !== '词组' && !it.word.includes(' ')) return false;
      if (filter === 'trap' && !it.isSecondaryTrap && !it.dict?.secondaryTrap) return false;
      if (filter === 'highfreq' && !it.isHighFreq && !it.dict?.isHighFreq) return false;
      if (filter === 'starred' && !it.starred) return false;
      if (q) {
        const hay = `${it.word} ${it.meaning} ${it.kaoyanCore || ''} ${it.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, filter, search]);

  useEffect(() => {
    setCardIndex(0);
    setFlipped(false);
  }, [filter, search, viewMode]);

  useEffect(() => {
    if (cardIndex >= filtered.length && filtered.length > 0) {
      setCardIndex(0);
    }
  }, [filtered.length, cardIndex]);

  const goPrevCard = () => {
    if (filtered.length === 0) return;
    setFlipped(false);
    setCardIndex((i) => (i - 1 + filtered.length) % filtered.length);
  };

  const goNextCard = () => {
    if (filtered.length === 0) return;
    setFlipped(false);
    setCardIndex((i) => (i + 1) % filtered.length);
  };

  useEffect(() => {
    if (viewMode !== 'flashcard' || filtered.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFlipped(false);
        setCardIndex((i) => (i + 1) % filtered.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFlipped(false);
        setCardIndex((i) => (i - 1 + filtered.length) % filtered.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, filtered.length]);

  const handleSetMastery = async (word: string, mastery: 'new' | 'learning' | 'mastered', reviewed = false) => {
    const res = await api.updateVocab(word, { mastery, reviewed });
    setItems((prev) => prev.map((it) => (it.word === word ? { ...it, ...res.item } : it)));
    onDataChanged();
  };

  const handleToggleStar = async (it: VocabItem) => {
    const res = await api.updateVocab(it.word, { starred: !it.starred });
    setItems((prev) => prev.map((x) => (x.word === it.word ? { ...x, ...res.item } : x)));
  };

  const handleSaveNote = async (word: string) => {
    const res = await api.updateVocab(word, { note: noteDraft });
    setItems((prev) => prev.map((x) => (x.word === word ? { ...x, ...res.item } : x)));
    setEditingNoteWord(null);
    onToast('已保存生词个人笔记');
  };

  const handleDelete = async (word: string) => {
    await api.deleteVocab(word);
    setItems((prev) => prev.filter((x) => x.word !== word));
    onDataChanged();
    onToast(`已从生词本移出 "${word}"`);
  };

  const currentCard = filtered[cardIndex] || null;
  const masteredCount = items.filter((i) => i.mastery === 'mastered').length;
  const phraseCount = items.filter((i) => i.pos === '词组' || i.word.includes(' ')).length;
  const trapCount = items.filter((i) => i.isSecondaryTrap || i.dict?.secondaryTrap).length;
  const highFreqCount = items.filter((i) => i.isHighFreq || i.dict?.isHighFreq).length;

  return (
    <div className="app-container">
      <header className="subpage-header">
        <div className="subpage-title-group">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <div>
            <h1 className="subpage-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BookMarked size={24} color="var(--seal-red)" />
              考研生词本
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>
              已收录 {items.length} 条（含词组 {phraseCount} 条）· 已掌握 {masteredCount} · 熟词僻义 {trapCount} · 十年高频 {highFreqCount}
            </div>
          </div>
        </div>

        <div className="mode-switch">
          <button
            type="button"
            className={`mode-switch-btn ${viewMode === 'list' ? 'active-word' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <List size={14} /> 精背卡片列表
          </button>
          <button
            type="button"
            className={`mode-switch-btn ${viewMode === 'flashcard' ? 'active-sentence' : ''}`}
            onClick={() => setViewMode('flashcard')}
          >
            <Layers size={14} /> 翻卡自测复习
          </button>
        </div>
      </header>

      <div className="filter-bar">
        {(
          [
            ['all', `全部 (${items.length})`],
            ['unmastered', `待复习 (${items.length - masteredCount})`],
            ['mastered', `已掌握 (${masteredCount})`],
            ['phrase', `🔗 词组短语 (${phraseCount})`],
            ['trap', `⚠️ 熟词僻义 (${trapCount})`],
            ['highfreq', `🔥 十年高频 (${highFreqCount})`],
            ['starred', `⭐ 已标星 (${items.filter((i) => i.starred).length})`],
          ] as [VocabFilter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`filter-pill ${filter === key ? 'active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}

        <input
          type="search"
          className="search-input"
          placeholder="搜索单词或考研释义..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: 'var(--ink-muted)' }}>正在打开生词本...</div>
      ) : filtered.length === 0 ? (
        <div className="notebook-card" style={{ textAlign: 'center', padding: '52px 24px', color: 'var(--ink-muted)' }}>
          <BookMarked size={36} style={{ opacity: 0.35, marginBottom: '10px' }} />
          <div style={{ fontSize: '16px', fontWeight: 600, color: 'var(--ink-secondary)' }}>
            {items.length === 0 ? '生词本暂无词汇' : '当前筛选条件下没有匹配单词'}
          </div>
          <p style={{ fontSize: '13.5px', maxWidth: '460px', margin: '8px auto 18px' }}>
            在首页书架点开任意年份真题，直接单击卷中不认识的英文单词，系统会以考研大纲要求词义即时翻译并自动收入此生词本。
          </p>
          <button type="button" className="icon-btn primary" onClick={onBack}>
            回书架挑一套真题开始精读
          </button>
        </div>
      ) : viewMode === 'flashcard' && currentCard ? (
        /* ==================== FLASHCARD SELF-TEST MODE ==================== */
        <div className="flashcard-stage">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', fontSize: '12.5px', color: 'var(--ink-muted)' }}>
            <span>
              复习进度：<strong>{cardIndex + 1}</strong> / {filtered.length}
            </span>
            <span>点击查询次数：{currentCard.clickCount} · 复习 {currentCard.reviewCount} 次</span>
          </div>

          <div
            style={{
              fontFamily: 'var(--font-serif-en)',
              fontSize: currentCard.word.includes(' ') ? '32px' : '42px',
              fontWeight: 700,
              color: 'var(--ink)',
              marginBottom: '8px',
            }}
          >
            {currentCard.word}
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '16px' }}>
            <button type="button" className="icon-btn" onClick={() => speakWord(currentCard.word)}>
              <Volume2 size={15} /> 朗读发音
            </button>
            {(currentCard.pos === '词组' || currentCard.word.includes(' ')) ? (
              <span className="kaoyan-tag phrase" style={{ alignSelf: 'center' }}>
                🔗 {currentCard.dict?.phraseGroup || '考研词组'}
              </span>
            ) : (
              currentCard.pos && <span className="kaoyan-tag pos" style={{ alignSelf: 'center' }}>{currentCard.pos}</span>
            )}
            {(currentCard.isSecondaryTrap || currentCard.dict?.secondaryTrap) && (
              <span className="kaoyan-tag trap" style={{ alignSelf: 'center' }}>
                <AlertTriangle size={12} /> 熟词僻义
              </span>
            )}
          </div>

          {currentCard.contexts[0] && (
            <div
              style={{
                background: 'var(--paper-warm)',
                padding: '12px 16px',
                borderRadius: '10px',
                fontFamily: 'var(--font-serif-en)',
                fontSize: '15.5px',
                color: 'var(--ink-secondary)',
                marginBottom: '22px',
                textAlign: 'left',
              }}
            >
              <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-sans)', color: 'var(--ink-muted)', marginBottom: '4px' }}>
                真题语境 · {currentCard.contexts[0].year}年 {currentCard.contexts[0].sectionLabel}
              </div>
              “{currentCard.contexts[0].sentence}”
            </div>
          )}

          {!flipped ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {filtered.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={goPrevCard}
                  title="查看上一个生词（快捷键 ←）"
                >
                  <ArrowLeft size={14} /> 上一个
                </button>
              )}
              <button
                type="button"
                className="icon-btn primary"
                style={{ padding: '11px 28px', fontSize: '15px' }}
                onClick={() => setFlipped(true)}
              >
                <RotateCw size={15} /> 翻转查看考研核心词义
              </button>
              {filtered.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={goNextCard}
                  title="暂不标记已掌握，跳过看下一个生词（快捷键 →）"
                >
                  跳过 · 下一个 <SkipForward size={14} />
                </button>
              )}
            </div>
          ) : (
            <div style={{ textAlign: 'left', borderTop: '1.5px dashed var(--paper-border-strong)', paddingTop: '18px' }}>
              <div style={{ fontFamily: 'var(--font-serif-cn)', fontSize: '20px', fontWeight: 700, color: 'var(--ink)', marginBottom: '8px' }}>
                {currentCard.kaoyanCore || currentCard.meaning}
              </div>
              {currentCard.dict?.secondaryTrap && (
                <div className="dict-trap-box">
                  <strong>熟词僻义：</strong>常见义“{currentCard.dict.secondaryTrap.common}” → 考研常考
                  <strong>【{currentCard.dict.secondaryTrap.kaoyan}】</strong>（{currentCard.dict.secondaryTrap.example}）
                </div>
              )}
              {(currentCard.dict?.collocation || currentCard.tip) && (
                <div className="dict-sub-block">
                  <strong>常考搭配：</strong>
                  {currentCard.dict?.collocation || currentCard.tip}
                </div>
              )}
              {currentCard.dict?.synonyms?.[0] && (
                <div className="dict-sub-block">
                  <strong>真题同义替换（{currentCard.dict.synonyms[0].concept}）：</strong>
                  {currentCard.dict.synonyms[0].words.join(' / ')}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '22px', flexWrap: 'wrap' }}>
                {filtered.length > 1 && (
                  <button type="button" className="icon-btn" onClick={goPrevCard}>
                    <ArrowLeft size={14} /> 上一个
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={async () => {
                    await handleSetMastery(currentCard.word, 'learning', true);
                    setFlipped(false);
                    setCardIndex((i) => (filtered.length > 1 ? (i + 1) % filtered.length : 0));
                  }}
                >
                  模糊 · 留待再背
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={goNextCard}
                  title="保留当前待复习状态，先跳过看下一个"
                >
                  跳过 · 下一个 <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn emerald"
                  onClick={async () => {
                    const willShrink = filter === 'unmastered';
                    const nextLen = willShrink ? filtered.length - 1 : filtered.length;
                    await handleSetMastery(currentCard.word, 'mastered', true);
                    setFlipped(false);
                    if (nextLen <= 0) setCardIndex(0);
                    else if (willShrink) setCardIndex((i) => Math.min(i, nextLen - 1));
                    else setCardIndex((i) => (i + 1) % nextLen);
                  }}
                >
                  <CheckCircle2 size={15} /> 彻底掌握 · 下一词
                </button>
              </div>
              <div style={{ textAlign: 'center', marginTop: '12px', fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                快捷键：<kbd>空格</kbd> 翻卡 · <kbd>←</kbd> 上一个 · <kbd>→</kbd> 跳过看下一个（下次仍会出现在待复习中）
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ==================== CARD LIST VIEW ==================== */
        <div className="vocab-grid">
          {filtered.map((it) => {
            const d = it.dict;
            const masteryLabel = it.mastery === 'mastered' ? '已掌握' : it.mastery === 'learning' ? '复习中' : '新收录';
            return (
              <div key={it.word} className="notebook-card" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'var(--font-serif-en)', fontSize: it.word.includes(' ') ? '20px' : '23px', fontWeight: 700 }}>
                        {it.word}
                      </span>
                      {(it.pos === '词组' || it.word.includes(' ')) ? (
                        <span className="kaoyan-tag phrase">🔗 {d?.phraseGroup || '词组'}</span>
                      ) : (
                        it.pos && <span className="kaoyan-tag pos">{it.pos}</span>
                      )}
                      <span
                        className="kaoyan-tag"
                        style={{
                          background: it.mastery === 'mastered' ? 'var(--emerald-soft)' : 'var(--paper-warm)',
                          color: it.mastery === 'mastered' ? 'var(--emerald)' : 'var(--ink-secondary)',
                        }}
                      >
                        {masteryLabel}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button type="button" className="icon-btn" style={{ padding: '5px 7px' }} onClick={() => speakWord(it.word)} title="朗读">
                      <Volume2 size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ padding: '5px 7px', color: it.starred ? 'var(--brass-dark)' : undefined }}
                      onClick={() => handleToggleStar(it)}
                      title="标星"
                    >
                      <Star size={14} fill={it.starred ? 'currentColor' : 'none'} />
                    </button>
                    <button type="button" className="icon-btn danger" style={{ padding: '5px 7px' }} onClick={() => handleDelete(it.word)} title="移出生词本">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="dict-badges">
                  {(it.isHighFreq || d?.isHighFreq) && (
                    <span className="kaoyan-tag highfreq">
                      <Flame size={11} /> 十年高频词{d?.freqGroup ? ` · ${d.freqGroup}` : ''}
                    </span>
                  )}
                  {(it.isSecondaryTrap || d?.secondaryTrap) && (
                    <span className="kaoyan-tag trap">
                      <AlertTriangle size={11} /> 熟词僻义
                    </span>
                  )}
                  <span style={{ fontSize: '11.5px', color: 'var(--ink-muted)', alignSelf: 'center' }}>
                    真题查阅 {it.clickCount} 次
                  </span>
                </div>

                <div className="dict-meaning">{it.kaoyanCore || it.meaning}</div>

                {d?.secondaryTrap && (
                  <div className="dict-trap-box">
                    <strong>熟词僻义：</strong>常见义“{d.secondaryTrap.common}” → 考研考
                    <strong>【{d.secondaryTrap.kaoyan}】</strong>（{d.secondaryTrap.example}）
                  </div>
                )}

                {(d?.collocation || it.tip) && (
                  <div className="dict-sub-block">
                    <strong>考点搭配：</strong>
                    {d?.collocation || it.tip}
                  </div>
                )}

                {d?.synonyms && d.synonyms.length > 0 && (
                  <div className="dict-sub-block">
                    <strong>同义替换（{d.synonyms[0].concept}）：</strong>
                    <span style={{ fontFamily: 'var(--font-serif-en)' }}>{d.synonyms[0].words.join(' / ')}</span>
                  </div>
                )}

                {it.contexts.length > 0 && (
                  <div style={{ marginTop: '10px', padding: '8px 10px', background: '#faf6ee', borderRadius: '8px', fontSize: '12.5px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', color: 'var(--ink-muted)' }}>
                      <span>真题原句 · {it.contexts[0].year}年 {it.contexts[0].sectionLabel}</span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ padding: '2px 7px', fontSize: '11px' }}
                        onClick={() => onOpenExam(it.contexts[0].year)}
                      >
                        <ExternalLink size={11} /> 回原卷
                      </button>
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif-en)', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                      {it.contexts[0].sentence}
                    </div>
                  </div>
                )}

                {/* Personal note */}
                <div style={{ marginTop: '10px' }}>
                  {editingNoteWord === it.word ? (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        className="search-input"
                        style={{ flex: 1, minWidth: 0, borderRadius: '7px' }}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="写下你的记忆法或语境备注..."
                      />
                      <button type="button" className="icon-btn primary" style={{ padding: '5px 10px' }} onClick={() => handleSaveNote(it.word)}>
                        保存
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed var(--paper-border-strong)' }}>
                      <button
                        type="button"
                        style={{ border: 'none', background: 'transparent', fontSize: '12px', color: 'var(--ink-muted)', padding: 0 }}
                        onClick={() => {
                          setEditingNoteWord(it.word);
                          setNoteDraft(it.note || '');
                        }}
                      >
                        {it.note ? `📝 笔记：${it.note}` : '+ 添加记忆笔记'}
                      </button>

                      <div style={{ display: 'flex', gap: '6px' }}>
                        {it.mastery !== 'mastered' ? (
                          <>
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ padding: '4px 10px', fontSize: '12px' }}
                              onClick={() => handleSetMastery(it.word, 'learning', true)}
                            >
                              稍后再背
                            </button>
                            <button
                              type="button"
                              className="icon-btn emerald"
                              style={{ padding: '4px 10px', fontSize: '12px' }}
                              onClick={() => handleSetMastery(it.word, 'mastered', true)}
                            >
                              <CheckCircle2 size={13} /> 标为已掌握
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => handleSetMastery(it.word, 'learning', false)}
                          >
                            放回待复习
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
