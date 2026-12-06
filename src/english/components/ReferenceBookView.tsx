import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckSquare, Compass, Square, Volume2 } from 'lucide-react';
import { api } from '../api';
import type { KaoyanReference } from '../types';
import { speakWord } from './DictPopover';

interface ReferenceBookViewProps {
  onBack: () => void;
}

type RefTab = 'core' | 'synonyms' | 'phrases' | 'secondary' | 'logic' | 'plan';

export const ReferenceBookView: React.FC<ReferenceBookViewProps> = ({ onBack }) => {
  const [refData, setRefData] = useState<KaoyanReference | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [tab, setTab] = useState<RefTab>('core');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.getReference().then((res) => {
      setRefData(res.reference);
      setChecks(res.checks);
    }).catch(() => {});
  }, []);

  const toggle = async (key: string) => {
    const nextVal = !checks[key];
    setChecks((prev) => ({ ...prev, [key]: nextVal }));
    const res = await api.toggleReferenceCheck(key, nextVal).catch(() => null);
    if (res) setChecks(res.checks);
  };

  if (!refData) {
    return (
      <div className="app-container" style={{ textAlign: 'center', paddingTop: '80px', color: 'var(--ink-muted)' }}>
        正在翻阅《十年高频词·同义替换宝典》...
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const checkedTotal = Object.values(checks).filter(Boolean).length;
  const totalCheckable =
    refData.coreWords.length + refData.synonyms.length + refData.phrases.length + refData.secondaryMeanings.length + refData.studyPlan.length;

  return (
    <div className="app-container">
      <header className="subpage-header">
        <div className="subpage-title-group">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <div>
            <h1 className="subpage-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Compass size={24} color="var(--amber)" />
              十年高频词 · 同义替换 · 常考词组宝典
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>
              直接基于本仓库 2017–2026 真题提炼（勾选进度已持久保存：{checkedTotal} / {totalCheckable}）
            </div>
          </div>
        </div>
      </header>

      <div className="filter-bar">
        {(
          [
            ['core', `高频核心词 (${refData.coreWords.length})`],
            ['synonyms', `同义替换 (${refData.synonyms.length}组)`],
            ['phrases', `常考词组 (${refData.phrases.length})`],
            ['secondary', `⚠️ 熟词僻义 (${refData.secondaryMeanings.length})`],
            ['logic', '逻辑词与态度词'],
            ['plan', '14天循环计划'],
          ] as [RefTab, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" className={`filter-pill ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}

        <input
          type="search"
          className="search-input"
          placeholder="搜索单词、词组或中文..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {tab === 'core' && (
        <div className="notebook-card" style={{ overflowX: 'auto' }}>
          <table className="log-table">
            <thead>
              <tr>
                <th style={{ width: '42px' }}>打卡</th>
                <th>单词</th>
                <th>词性</th>
                <th>考研核心义</th>
                <th>常考搭配 / 辨析</th>
                <th>语义场</th>
              </tr>
            </thead>
            <tbody>
              {refData.coreWords
                .filter((w) => !q || `${w.word} ${w.meaning} ${w.collocation} ${w.group}`.toLowerCase().includes(q))
                .map((w, idx) => {
                  const ck = `core-${idx}-${w.word}`;
                  const done = Boolean(checks[ck]);
                  return (
                    <tr key={ck} style={{ opacity: done ? 0.62 : 1 }}>
                      <td>
                        <button type="button" style={{ border: 'none', background: 'transparent', color: done ? 'var(--emerald)' : 'var(--ink-muted)' }} onClick={() => toggle(ck)}>
                          {done ? <CheckSquare size={17} /> : <Square size={17} />}
                        </button>
                      </td>
                      <td>
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', padding: 0, fontFamily: 'var(--font-serif-en)', fontSize: '16px', fontWeight: 700, color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          onClick={() => speakWord(w.word)}
                        >
                          {w.word} <Volume2 size={12} color="var(--ink-muted)" />
                        </button>
                      </td>
                      <td><span className="kaoyan-tag pos">{w.pos}</span></td>
                      <td><strong>{w.meaning}</strong></td>
                      <td style={{ fontFamily: 'var(--font-serif-en)', fontSize: '13.5px', color: 'var(--ink-secondary)' }}>{w.collocation}</td>
                      <td><span className="kaoyan-tag highfreq">{w.group}</span></td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'synonyms' && (
        <>
          <div className="notebook-card" style={{ overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)', fontSize: '17px' }}>真题同义改写经典 12 例</h3>
            <table className="log-table">
              <thead>
                <tr><th>年份题号</th><th>原文关键表达</th><th>正确项改写</th></tr>
              </thead>
              <tbody>
                {refData.realParaphrases.map((rp, i) => (
                  <tr key={i}>
                    <td><strong>{rp.source}</strong></td>
                    <td style={{ fontFamily: 'var(--font-serif-en)' }}>{rp.original}</td>
                    <td style={{ fontFamily: 'var(--font-serif-en)', color: 'var(--emerald)', fontWeight: 600 }}>{rp.paraphrase}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="notebook-card" style={{ overflowX: 'auto' }}>
            <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)', fontSize: '17px' }}>75 组阅读核心同义替换</h3>
            <table className="log-table">
              <thead>
                <tr><th style={{ width: '42px' }}>打卡</th><th>语义场</th><th>高频替换词群</th><th>辨析 / 真题提示</th></tr>
              </thead>
              <tbody>
                {refData.synonyms
                  .filter((s) => !q || `${s.concept} ${s.words.join(' ')} ${s.note}`.toLowerCase().includes(q))
                  .map((s, idx) => {
                    const ck = `syn-${idx}-${s.concept}`;
                    const done = Boolean(checks[ck]);
                    return (
                      <tr key={ck} style={{ opacity: done ? 0.62 : 1 }}>
                        <td>
                          <button type="button" style={{ border: 'none', background: 'transparent', color: done ? 'var(--emerald)' : 'var(--ink-muted)' }} onClick={() => toggle(ck)}>
                            {done ? <CheckSquare size={17} /> : <Square size={17} />}
                          </button>
                        </td>
                        <td><strong>{s.concept}</strong></td>
                        <td style={{ fontFamily: 'var(--font-serif-en)', fontSize: '14.5px', color: 'var(--navy)', fontWeight: 600 }}>
                          {s.words.join(' / ')}
                        </td>
                        <td style={{ color: 'var(--ink-secondary)' }}>{s.note}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'phrases' && (
        <div className="notebook-card" style={{ overflowX: 'auto' }}>
          <table className="log-table">
            <thead>
              <tr><th style={{ width: '42px' }}>打卡</th><th>常考词组</th><th>核心含义</th><th>例句 / 用法</th><th>分类</th></tr>
            </thead>
            <tbody>
              {refData.phrases
                .filter((p) => !q || `${p.phrase} ${p.meaning} ${p.example} ${p.group}`.toLowerCase().includes(q))
                .map((p, idx) => {
                  const ck = `ph-${idx}-${p.phrase}`;
                  const done = Boolean(checks[ck]);
                  return (
                    <tr key={ck} style={{ opacity: done ? 0.62 : 1 }}>
                      <td>
                        <button type="button" style={{ border: 'none', background: 'transparent', color: done ? 'var(--emerald)' : 'var(--ink-muted)' }} onClick={() => toggle(ck)}>
                          {done ? <CheckSquare size={17} /> : <Square size={17} />}
                        </button>
                      </td>
                      <td style={{ fontFamily: 'var(--font-serif-en)', fontWeight: 700, fontSize: '15px' }}>{p.phrase}</td>
                      <td><strong>{p.meaning}</strong></td>
                      <td style={{ fontFamily: 'var(--font-serif-en)', color: 'var(--ink-secondary)' }}>{p.example}</td>
                      <td><span className="kaoyan-tag pos">{p.group}</span></td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'secondary' && (
        <div className="notebook-card" style={{ overflowX: 'auto' }}>
          <table className="log-table">
            <thead>
              <tr><th style={{ width: '42px' }}>打卡</th><th>单词</th><th>常见第一义</th><th>⚠️ 考研高频僻义</th><th>真题搭配例句</th></tr>
            </thead>
            <tbody>
              {refData.secondaryMeanings
                .filter((s) => !q || `${s.word} ${s.commonMeaning} ${s.kaoyanMeaning} ${s.example}`.toLowerCase().includes(q))
                .map((s, idx) => {
                  const ck = `sec-${idx}-${s.word}`;
                  const done = Boolean(checks[ck]);
                  return (
                    <tr key={ck} style={{ opacity: done ? 0.62 : 1 }}>
                      <td>
                        <button type="button" style={{ border: 'none', background: 'transparent', color: done ? 'var(--emerald)' : 'var(--ink-muted)' }} onClick={() => toggle(ck)}>
                          {done ? <CheckSquare size={17} /> : <Square size={17} />}
                        </button>
                      </td>
                      <td style={{ fontFamily: 'var(--font-serif-en)', fontWeight: 700, fontSize: '16px' }}>{s.word}</td>
                      <td style={{ color: 'var(--ink-muted)' }}>{s.commonMeaning}</td>
                      <td><strong style={{ color: 'var(--seal-red)' }}>{s.kaoyanMeaning}</strong></td>
                      <td style={{ fontFamily: 'var(--font-serif-en)' }}>{s.example}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'logic' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
          <div className="notebook-card">
            <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)' }}>七大逻辑关系信号词</h3>
            <table className="log-table">
              <thead><tr><th>逻辑</th><th>高频信号词</th><th>做题作用</th></tr></thead>
              <tbody>
                {refData.logicWords.map((l, i) => (
                  <tr key={i}>
                    <td><strong>{l.relation}</strong></td>
                    <td style={{ fontFamily: 'var(--font-serif-en)', color: 'var(--navy)' }}>{l.words.join(', ')}</td>
                    <td>{l.tip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="notebook-card">
            <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)' }}>作者态度词速查</h3>
            <table className="log-table">
              <thead><tr><th>态度倾向</th><th>真题高频词</th></tr></thead>
              <tbody>
                {refData.attitudeWords.map((a, i) => (
                  <tr key={i}>
                    <td><strong>{a.category}</strong></td>
                    <td style={{ fontFamily: 'var(--font-serif-en)', color: 'var(--emerald)', fontWeight: 600 }}>{a.words.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'plan' && (
        <div className="notebook-card" style={{ overflowX: 'auto' }}>
          <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)' }}>14 天三轮循环背诵打卡表</h3>
          <table className="log-table">
            <thead>
              <tr><th style={{ width: '48px' }}>打卡</th><th>天数</th><th>当日任务</th><th>复盘方式</th></tr>
            </thead>
            <tbody>
              {refData.studyPlan.map((p, idx) => {
                const ck = `plan-${idx}`;
                const done = Boolean(checks[ck]);
                return (
                  <tr key={ck} style={{ opacity: done ? 0.65 : 1 }}>
                    <td>
                      <button type="button" style={{ border: 'none', background: 'transparent', color: done ? 'var(--emerald)' : 'var(--ink-muted)' }} onClick={() => toggle(ck)}>
                        {done ? <CheckSquare size={18} /> : <Square size={18} />}
                      </button>
                    </td>
                    <td><strong>{p.day}</strong></td>
                    <td>{p.task}</td>
                    <td style={{ color: 'var(--ink-secondary)' }}>{p.reviewMethod}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
