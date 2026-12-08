import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { AIReport, AnalyticsData, AttemptRecord, QuestionLogEntry } from '../types';

interface AILogViewProps {
  onBack: () => void;
  onOpenExam: (year: number) => void;
  onOpenSettings: () => void;
  onToast: (msg: string) => void;
  onDataChanged: () => void;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  cloze: '完形填空',
  reading_detail: '阅读·细节',
  reading_inference: '阅读·推理',
  reading_main_idea: '阅读·主旨',
  reading_attitude: '阅读·态度',
  reading_vocab: '阅读·词义',
  reading_example: '阅读·例证',
  part_b_matching: '新题型·匹配',
  part_b_subheading: '新题型·小标题',
};

const RadarChart: React.FC<{ data: { axis: string; score: number }[] }> = ({ data }) => {
  const cx = 165;
  const cy = 148;
  const maxR = 96;
  const n = data.length;

  const getPoint = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1.0];
  const polyPoints = data
    .map((d, i) => {
      const p = getPoint(i, Math.max(0.06, d.score / 100));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 330 296" style={{ width: '100%', maxWidth: '340px', margin: '0 auto', display: 'block' }}>
      {rings.map((r) => (
        <polygon
          key={r}
          points={data
            .map((_, i) => {
              const p = getPoint(i, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="#d7cab4"
          strokeWidth="1"
          strokeDasharray={r === 1 ? undefined : '3 3'}
        />
      ))}

      {data.map((_, i) => {
        const p = getPoint(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#ddd1bc" strokeWidth="1" />;
      })}

      <polygon points={polyPoints} fill="rgba(31, 54, 82, 0.22)" stroke="#1f3652" strokeWidth="2.4" />

      {data.map((d, i) => {
        const pt = getPoint(i, Math.max(0.06, d.score / 100));
        const lp = getPoint(i, 1.24);
        return (
          <g key={d.axis}>
            <circle cx={pt.x} cy={pt.y} r="4.2" fill="#a53328" stroke="#fff" strokeWidth="1.5" />
            <text
              x={lp.x}
              y={lp.y}
              textAnchor="middle"
              dominantBaseline="middle"
              style={{ fontSize: '11.5px', fontWeight: 600, fill: '#3d3328' }}
            >
              {d.axis}
            </text>
            <text
              x={lp.x}
              y={lp.y + 14}
              textAnchor="middle"
              dominantBaseline="middle"
              style={{ fontSize: '11px', fontWeight: 700, fill: '#1f3652' }}
            >
              {d.score}分
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const AILogView: React.FC<AILogViewProps> = ({
  onBack,
  onOpenExam,
  onOpenSettings,
  onToast,
  onDataChanged,
}) => {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [reports, setReports] = useState<AIReport[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [questionLogs, setQuestionLogs] = useState<QuestionLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<'reports' | 'questions' | 'attempts'>('reports');
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [filterYear, setFilterYear] = useState('all');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getAILog();
      setAnalytics(res.analytics);
      setReports(res.reports);
      setAttempts(res.attempts);
      setQuestionLogs(res.questionLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.generateAILog();
      setReports((prev) => [res.report, ...prev]);
      setAnalytics(res.analytics);
      onDataChanged();
      onToast('AI 实力诊断与分数预测日志已更新！');
    } catch (err) {
      onToast(`生成失败：${err instanceof Error ? err.message : '请稍后重试'}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteAttempt = async (attempt: AttemptRecord) => {
    const ok = window.confirm(
      `确定删除「${attempt.year}年 · ${attempt.scopeLabel}（第 ${attempt.round} 刷，${attempt.correctCount}/${attempt.totalQuestions}）」这条交卷记录吗？\n\n删除后会自动清除该次答题日志对 AI 预测的影响，并解锁该篇草稿供您重新填入真实答案。`
    );
    if (!ok) return;
    try {
      const res = await api.deleteAttempt(attempt.id);
      setAnalytics(res.analytics);
      setReports(res.reports);
      setAttempts(res.attempts);
      setQuestionLogs(res.questionLogs);
      onDataChanged();
      onToast(`已删除 ${attempt.year}年 ${attempt.scopeLabel}（第 ${attempt.round} 刷）误交记录，AI 预测已即时重算！`);
    } catch (err) {
      onToast(`删除失败：${err instanceof Error ? err.message : '请稍后重试'}`);
    }
  };

  const handleDeleteReport = async (report: AIReport) => {
    const ok = window.confirm(`确定删除这条 AI 诊断日志（${report.trigger}）吗？`);
    if (!ok) return;
    try {
      const res = await api.deleteAIReport(report.id);
      setReports(res.reports);
      onDataChanged();
      onToast('已删除该条 AI 诊断日志');
    } catch {
      onToast('删除失败，请稍后重试');
    }
  };

  const filteredQLogs = questionLogs.filter((q) => {
    if (onlyWrong && q.isCorrect) return false;
    if (filterYear !== 'all' && String(q.year) !== filterYear) return false;
    return true;
  });

  if (loading || !analytics) {
    return (
      <div className="app-container" style={{ textAlign: 'center', paddingTop: '80px', color: 'var(--ink-muted)' }}>
        正在汇总十年真题作答日志与 AI 预测模型...
      </div>
    );
  }

  return (
    <div className="app-container">
      <header className="subpage-header">
        <div className="subpage-title-group">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} /> 返回书架
          </button>
          <div>
            <h1 className="subpage-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <BrainCircuit size={24} color="var(--navy)" />
              AI 实战诊断与实力预测日志
            </h1>
            <div style={{ fontSize: '13px', color: 'var(--ink-muted)' }}>
              累计刷题 {analytics.uniqueQuestionsDone}/450 题（共 {analytics.totalAnsweredEvents} 条答题记录）· 综合正确率 {analytics.overallAccuracy}% · 目标 {analytics.targetScore} 分
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="icon-btn" onClick={onOpenSettings}>
            <Settings size={14} /> 目标分 / AI 引擎设置
          </button>
          <button type="button" className="icon-btn primary" disabled={generating} onClick={handleGenerate}>
            <RefreshCw size={14} className={generating ? 'spin' : ''} />
            {generating ? 'AI 诊断生成中...' : 'AI 生成最新实力诊断日志'}
          </button>
        </div>
      </header>

      {/* Top Hero: Score Prediction + 5-Axis Radar */}
      <div className="ai-hero-grid">
        <div className="ai-score-hero">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12.5px', letterSpacing: '0.08em', color: '#f4d996', fontWeight: 600 }}>
              考研英语（二）全卷百分制实力预测
            </span>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: '99px',
                background: 'rgba(246, 220, 155, 0.18)',
                border: '1px solid rgba(246, 220, 155, 0.45)',
                color: '#fae4a8',
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              {analytics.levelBadge}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '14px', marginTop: '14px', flexWrap: 'wrap' }}>
            <div className="ai-score-big">
              {analytics.uniqueQuestionsDone > 0 ? analytics.predictedTotal : '--'}
              <span style={{ fontSize: '20px', fontWeight: 500, marginLeft: '4px' }}>分</span>
            </div>
            {analytics.uniqueQuestionsDone > 0 && (
              <div style={{ fontSize: '14px', color: 'rgba(252, 247, 235, 0.85)' }}>
                <div>
                  预测区间：<strong>{analytics.predictedRange[0]} — {analytics.predictedRange[1]} 分</strong>（置信度 {analytics.sampleConfidence}%）
                </div>
                <div style={{ fontSize: '12.5px', opacity: 0.8, marginTop: '2px' }}>
                  {analytics.levelTitle}
                </div>
              </div>
            )}
          </div>

          {/* Target progress bar */}
          <div style={{ marginTop: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'rgba(252, 247, 235, 0.8)', marginBottom: '5px' }}>
              <span>A区国家线参考 (~45-52分)</span>
              <span>你的目标线：{analytics.targetScore} 分</span>
            </div>
            <div style={{ height: '8px', borderRadius: '99px', background: 'rgba(255,255,255,0.16)', overflow: 'hidden', position: 'relative' }}>
              <div
                style={{
                  width: `${Math.min(100, analytics.predictedTotal)}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #e5b961, #f6e0a2)',
                  borderRadius: '99px',
                }}
              />
            </div>
          </div>

          <div className="score-mini-grid">
            <div className="score-mini-box">
              <span>完形估分 /10</span>
              <strong>{analytics.scoreBreakdown.cloze}</strong>
            </div>
            <div className="score-mini-box">
              <span>阅读A估分 /40</span>
              <strong>{analytics.scoreBreakdown.readingA}</strong>
            </div>
            <div className="score-mini-box">
              <span>新题型 /10</span>
              <strong>{analytics.scoreBreakdown.readingB}</strong>
            </div>
            <div className="score-mini-box">
              <span>翻译估分 /15</span>
              <strong>{analytics.scoreBreakdown.translation}</strong>
            </div>
            <div className="score-mini-box">
              <span>写作估分 /25</span>
              <strong>{analytics.scoreBreakdown.writing}</strong>
            </div>
          </div>
        </div>

        <div className="notebook-card" style={{ marginBottom: 0 }}>
          <h3 style={{ margin: '0 0 6px', fontFamily: 'var(--font-serif-cn)', fontSize: '17px' }}>
            五维考研能力雷达图
          </h3>
          <div style={{ fontSize: '12px', color: 'var(--ink-muted)', marginBottom: '4px' }}>
            结合客观题正确率、题型细分与生词掌握度动态测算
          </div>
          <RadarChart data={analytics.radar} />
        </div>
      </div>

      {/* Middle Analytics Row: Year Trend + Error Root Cause Taxonomy */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', marginBottom: '24px' }}>
        <div className="notebook-card" style={{ marginBottom: 0 }}>
          <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)', fontSize: '17px', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <TrendingUp size={17} color="var(--emerald)" /> 历年真题得分表现
          </h3>
          {analytics.yearTrend.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', fontSize: '13.5px', padding: '18px 0' }}>
              完成任意年份试卷的批改后，这里将绘制您的十年真题正确率与客观题折算分走势。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {analytics.yearTrend.map((yt) => (
                <div key={yt.year} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ padding: '3px 9px', fontSize: '12.5px', fontWeight: 700, minWidth: '58px', justifyContent: 'center' }}
                    onClick={() => onOpenExam(yt.year)}
                  >
                    {yt.year}
                  </button>
                  <div style={{ flex: 1, height: '14px', background: 'var(--paper-warm)', borderRadius: '99px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${yt.accuracy}%`,
                        height: '100%',
                        background: yt.accuracy >= 75 ? 'var(--emerald)' : yt.accuracy >= 55 ? 'var(--navy)' : 'var(--seal-red)',
                        borderRadius: '99px',
                      }}
                    />
                  </div>
                  <div style={{ minWidth: '128px', textAlign: 'right', fontSize: '12.5px', fontVariantNumeric: 'tabular-nums' }}>
                    <strong>{yt.accuracy}%</strong> · 折合 {yt.projected60}/60
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="notebook-card" style={{ marginBottom: 0 }}>
          <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif-cn)', fontSize: '17px', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <AlertCircle size={17} color="var(--seal-red)" /> 错题病因画像（30年命题规律归因）
          </h3>
          {analytics.topErrors.length === 0 ? (
            <div style={{ color: 'var(--ink-muted)', fontSize: '13.5px', padding: '18px 0' }}>
              暂无错题记录。提交真题作答后，系统将结合 450 题名师详解自动归纳您的丢分陷阱类型。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {analytics.topErrors.map((err) => (
                <div key={err.id} style={{ padding: '10px 12px', background: '#faf6ee', borderRadius: '9px', borderLeft: '3px solid var(--seal-red)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '13.5px', color: 'var(--ink)' }}>{err.label}</strong>
                    <span className="kaoyan-tag trap">{err.count} 题失分</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--ink-muted)', marginBottom: '4px' }}>
                    典型错题：{err.samples.join(' · ')}
                  </div>
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-secondary)' }}>
                    <strong>处方：</strong>{err.advice}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabs: AI Diagnostic Reports | Chronological Question Log | Submission Attempts */}
      <div className="filter-bar">
        <button type="button" className={`filter-pill ${activeTab === 'reports' ? 'active' : ''}`} onClick={() => setActiveTab('reports')}>
          ✨ AI 诊断日志流 ({reports.length})
        </button>
        <button type="button" className={`filter-pill ${activeTab === 'questions' ? 'active' : ''}`} onClick={() => setActiveTab('questions')}>
          📋 全量做题明细日志 ({questionLogs.length})
        </button>
        <button type="button" className={`filter-pill ${activeTab === 'attempts' ? 'active' : ''}`} onClick={() => setActiveTab('attempts')}>
          🗂️ 交卷历史记录 ({attempts.length})
        </button>
      </div>

      {activeTab === 'reports' && (
        <div>
          {reports.length === 0 ? (
            <div className="notebook-card" style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--ink-muted)' }}>
              <Sparkles size={34} style={{ opacity: 0.4, marginBottom: '8px' }} />
              <div style={{ fontSize: '15.5px', fontWeight: 600, color: 'var(--ink-secondary)' }}>尚未生成 AI 诊断日志</div>
              <p style={{ fontSize: '13.5px', margin: '8px auto 16px', maxWidth: '460px' }}>
                每次交卷/批改本篇时会自动生成一条新的诊断日志；您也可以点击上方“AI 生成最新实力诊断日志”按钮立即生成。
              </p>
              <button type="button" className="icon-btn primary" onClick={handleGenerate}>
                立即生成首份 AI 实力诊断日志
              </button>
            </div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="notebook-card">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="section-cn-tag">{rep.trigger}</span>
                    <span className="kaoyan-tag highfreq">{rep.levelBadge}</span>
                    <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>{rep.engine}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                      {new Date(rep.createdAt).toLocaleString('zh-CN')}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ padding: '3px 8px', fontSize: '11.5px', color: 'var(--seal-red)' }}
                      onClick={() => handleDeleteReport(rep)}
                      title="删除此条诊断日志"
                    >
                      <Trash2 size={12} /> 删除
                    </button>
                  </div>
                </div>

                <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif-cn)', fontSize: '19px', color: 'var(--navy)' }}>
                  {rep.headline}
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '14px', lineHeight: 1.75, color: 'var(--ink-secondary)' }}>
                  {rep.summary}
                </p>

                {rep.mentorBonusNote && (
                  <div
                    style={{
                      background: '#f2f6fb',
                      borderLeft: '3px solid var(--navy)',
                      padding: '12px 14px',
                      borderRadius: '0 8px 8px 0',
                      marginBottom: '14px',
                      fontSize: '13.5px',
                      lineHeight: 1.75,
                    }}
                  >
                    <strong>🎓 AI 大模型名师深度点评：</strong>
                    {rep.mentorBonusNote}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                  <div className="dict-sub-block" style={{ marginTop: 0, background: '#f2f8f4' }}>
                    <strong style={{ color: 'var(--emerald)' }}>✅ 优势亮点</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: '18px', lineHeight: 1.65 }}>
                      {rep.strengths.map((s, i) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                  <div className="dict-sub-block" style={{ marginTop: 0, background: '#fcf3f2' }}>
                    <strong style={{ color: 'var(--seal-red)' }}>⚠️ 短板预警</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: '18px', lineHeight: 1.65 }}>
                      {rep.weaknesses.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </div>
                  <div className="dict-sub-block" style={{ marginTop: 0, background: '#fbf6ec' }}>
                    <strong style={{ color: 'var(--amber)' }}>📌 30年名师备考处方</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: '18px', lineHeight: 1.65 }}>
                      {rep.prescription.map((p, i) => <li key={i}>{p}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'questions' && (
        <div className="notebook-card">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '14px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
              <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} />
              仅看错题（高频复盘）
            </label>
            <select
              className="search-input"
              style={{ minWidth: '130px' }}
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
            >
              <option value="all">全部年份</option>
              {[2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => (
                <option key={y} value={String(y)}>{y} 年</option>
              ))}
            </select>
            <span style={{ fontSize: '12.5px', color: 'var(--ink-muted)' }}>
              显示 {filteredQLogs.length} 条记录
            </span>
          </div>

          {filteredQLogs.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-muted)' }}>暂无符合条件的题目日志</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="log-table">
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>年份</th>
                    <th>题号</th>
                    <th>题型分类</th>
                    <th>我的作答</th>
                    <th>正确答案</th>
                    <th>结果</th>
                    <th>回卷</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredQLogs.map((ql) => (
                    <tr key={ql.id}>
                      <td style={{ color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                        {new Date(ql.timestamp).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td><strong>{ql.year}</strong> (第{ql.round}刷)</td>
                      <td><strong>Q{ql.questionNumber}</strong></td>
                      <td>{QUESTION_TYPE_LABELS[ql.questionType] || ql.questionType}</td>
                      <td>
                        <strong style={{ color: ql.isCorrect ? 'var(--emerald)' : 'var(--seal-red)' }}>
                          {ql.userAnswer || '未作答'}
                        </strong>
                      </td>
                      <td><strong>{ql.correctAnswer}</strong></td>
                      <td>
                        {ql.isCorrect ? (
                          <span style={{ color: 'var(--emerald)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                            <CheckCircle2 size={14} /> 正确
                          </span>
                        ) : (
                          <span style={{ color: 'var(--seal-red)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                            <XCircle size={14} /> 错误
                          </span>
                        )}
                      </td>
                      <td>
                        <button type="button" className="icon-btn" style={{ padding: '3px 8px', fontSize: '12px' }} onClick={() => onOpenExam(ql.year)}>
                          <ExternalLink size={11} /> 定位
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'attempts' && (
        <div className="notebook-card">
          {attempts.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-muted)' }}>暂无交卷记录</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="log-table">
                <thead>
                  <tr>
                    <th>提交时间</th>
                    <th>年份</th>
                    <th>作答范围</th>
                    <th>轮次</th>
                    <th>答对 / 总题</th>
                    <th>正确率</th>
                    <th>实得分</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a) => (
                    <tr key={a.id}>
                      <td style={{ color: 'var(--ink-muted)' }}>{new Date(a.submittedAt).toLocaleString('zh-CN')}</td>
                      <td><strong>{a.year}年</strong></td>
                      <td>{a.scopeLabel}</td>
                      <td>第 {a.round} 刷</td>
                      <td>{a.correctCount} / {a.totalQuestions}</td>
                      <td><strong>{a.accuracy}%</strong></td>
                      <td><strong style={{ color: 'var(--navy)' }}>{a.scoreEarned} / {a.scorePossible}</strong></td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button type="button" className="icon-btn" style={{ padding: '3px 8px', fontSize: '12px' }} onClick={() => onOpenExam(a.year)}>
                            进入复盘
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ padding: '3px 8px', fontSize: '12px', color: 'var(--seal-red)', borderColor: '#e6c2be' }}
                            onClick={() => handleDeleteAttempt(a)}
                            title="删除误交记录并重算 AI 预测"
                          >
                            <Trash2 size={12} /> 删除误交
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
