import React from 'react';
import {
  BookMarked,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Compass,
  Library,
  Settings,
  Sparkles,
  Target,
} from 'lucide-react';
import type { ExamShelfItem, LibrarySummary } from '../types';

interface BookshelfHomeProps {
  exams: ExamShelfItem[];
  summary: LibrarySummary;
  onOpenExam: (year: number) => void;
  onOpenVocab: () => void;
  onOpenSentences: () => void;
  onOpenAILog: () => void;
  onOpenReference: () => void;
  onOpenEssays: () => void;
  onOpenSettings: () => void;
}

// Curated vintage university press cloth binding palettes (10 distinct rich tones)
const YEAR_BINDINGS: Record<number, { bg: string; accent: string }> = {
  2017: { bg: 'linear-gradient(155deg, #274c3e 0%, #18342a 100%)', accent: '#e7c97a' },
  2018: { bg: 'linear-gradient(155deg, #6d2828 0%, #481818 100%)', accent: '#f0cf8c' },
  2019: { bg: 'linear-gradient(155deg, #233c59 0%, #15263b 100%)', accent: '#e5c882' },
  2020: { bg: 'linear-gradient(155deg, #6c4d24 0%, #473215 100%)', accent: '#f3d997' },
  2021: { bg: 'linear-gradient(155deg, #3e3152 0%, #271e36 100%)', accent: '#ebd08d' },
  2022: { bg: 'linear-gradient(155deg, #224d54 0%, #153338 100%)', accent: '#ebd08e' },
  2023: { bg: 'linear-gradient(155deg, #75392a 0%, #4e2318 100%)', accent: '#f1d38d' },
  2024: { bg: 'linear-gradient(155deg, #2f435a 0%, #1c2a3a 100%)', accent: '#e8cb86' },
  2025: { bg: 'linear-gradient(155deg, #3f4e32 0%, #27321e 100%)', accent: '#ebd18a' },
  2026: { bg: 'linear-gradient(155deg, #522839 0%, #341723 100%)', accent: '#f5da99' },
};

export const BookshelfHome: React.FC<BookshelfHomeProps> = ({
  exams,
  summary,
  onOpenExam,
  onOpenVocab,
  onOpenSentences,
  onOpenAILog,
  onOpenReference,
  onOpenEssays,
  onOpenSettings,
}) => {
  const tier1 = exams.filter((e) => e.year <= 2021);
  const tier2 = exams.filter((e) => e.year >= 2022);
  const completedPapers = exams.filter((e) => e.stats.submittedUniqueCount >= 20).length;

  const renderExamBook = (item: ExamShelfItem) => {
    const binding = YEAR_BINDINGS[item.year] || YEAR_BINDINGS[2017];
    const doneQs = Math.max(item.stats.submittedUniqueCount, item.stats.draftAnswered);
    const pct = Math.min(100, Math.round((doneQs / 45) * 100));
    const hasCompleted = item.stats.attemptsCount > 0;

    return (
      <div className="book-slot" key={item.year}>
        <div className="book-hover-card">
          <h4>{item.year} 年阅读四篇主题</h4>
          <ul>
            {item.summaryTopics.map((t, idx) => (
              <li key={idx}>Text {idx + 1}：{t}</li>
            ))}
          </ul>
          <div style={{ marginTop: '7px', fontSize: '11px', color: 'var(--ink-muted)' }}>
            新题型：{item.partBType === 'subheading' ? '段落小标题' : '人物观点匹配'} · 图表作文：{item.chartTitle || '真题原图'}
          </div>
        </div>

        <button
          type="button"
          className="book-volume"
          style={{ background: binding.bg }}
          onClick={() => onOpenExam(item.year)}
        >
          <div className="book-inner-frame" />
          {hasCompleted && <div className="book-ribbon gold" title="已有作答记录" />}
          {!hasCompleted && item.stats.draftAnswered > 0 && <div className="book-ribbon" title="正在作答" />}

          <div>
            <div className="book-year-tag" style={{ color: binding.accent }}>
              {item.year}
            </div>
            <div className="book-series">考研英语（二）</div>
            <div className="book-cloze-preview">
              {item.clozeTitle ? `完形：${item.clozeTitle}` : '全国硕士研究生招生考试真题'}
            </div>
          </div>

          <div className="book-footer">
            <div className={`book-status-pill ${hasCompleted ? 'done' : ''}`}>
              {item.stats.bestFullScore !== null ? (
                <>
                  <span>
                    <CheckCircle2 size={11} style={{ verticalAlign: '-2px', marginRight: '3px' }} />
                    {item.stats.fullAttemptsCount}刷最高
                  </span>
                  <strong>{item.stats.bestFullScore}/60</strong>
                </>
              ) : item.stats.latestScore ? (
                <>
                  <span>已练 {item.stats.submittedUniqueCount}/45 题</span>
                  <strong>{item.stats.latestScore.accuracy}%</strong>
                </>
              ) : item.stats.draftAnswered > 0 ? (
                <>
                  <span>作答中</span>
                  <strong>{item.stats.draftAnswered}/45</strong>
                </>
              ) : (
                <>
                  <span>未拆封</span>
                  <span>45题+译写</span>
                </>
              )}
            </div>
            <div className="book-progress-track">
              <div className="book-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </button>
      </div>
    );
  };

  return (
    <div className="app-container">
      {/* Study Library Masthead */}
      <header className="study-header">
        <div className="study-brand">
          <span className="study-eyebrow">POSTGRADUATE ENGLISH II ARCHIVE · 2017—2026</span>
          <h1 className="study-title">
            考研英语（二）十年真题书架
            <span className="study-seal">三十年精研版</span>
          </h1>
          <p className="study-subtitle">
            全卷原题交互作答 · 考研大纲词义点词即译 · 首次隐藏/二刷可控译文 · 长难句句法收藏 · AI 实力诊断预测
          </p>
        </div>

        <div className="vitals-ribbon">
          <button type="button" className="vital-chip" onClick={onOpenAILog} title="查看 AI 实力预测与诊断日志">
            <Target size={15} color="var(--navy)" />
            <span>
              AI 预测：
              <strong style={{ marginLeft: '3px', color: 'var(--navy)' }}>
                {summary.predictedTotal > 0 ? `${summary.predictedRange[0]}–${summary.predictedRange[1]} 分` : '待首卷评估'}
              </strong>
            </span>
          </button>

          <div className="vital-chip">
            <BookOpen size={15} color="var(--emerald)" />
            <span>
              已刷题：<strong>{summary.totalQuestionsDone}</strong> / 450
            </span>
          </div>

          <button type="button" className="icon-btn" onClick={onOpenSettings} title="设置目标分数与 AI 引擎">
            <Settings size={15} />
            <span>目标 {summary.targetScore}分</span>
          </button>
        </div>
      </header>

      {/* Handcrafted 3-Tier Solid Walnut Bookshelf Cabinet */}
      <main className="bookshelf-cabinet">
        {/* TIER 1: 2017 - 2021 */}
        <section className="shelf-tier">
          <div className="shelf-header-row">
            <span className="brass-plaque">
              <Library size={13} /> 典藏真题架 · 壹（2017 — 2021）
            </span>
            <span className="shelf-hint">悬停预览阅读主题 · 点击整卷开考（已深度练习 {completedPapers}/10 卷）</span>
          </div>
          <div className="books-row">{tier1.map(renderExamBook)}</div>
          <div className="shelf-plank" />
        </section>

        {/* TIER 2: 2022 - 2026 */}
        <section className="shelf-tier">
          <div className="shelf-header-row">
            <span className="brass-plaque">
              <Library size={13} /> 典藏真题架 · 贰（2022 — 2026）
            </span>
            <span className="shelf-hint">近五年命题趋势核心卷 · 含最新 2026 真题与原卷高清图表</span>
          </div>
          <div className="books-row">{tier2.map(renderExamBook)}</div>
          <div className="shelf-plank" />
        </section>

        {/* TIER 3: Personal Study Volumes RIGHT ON THE BOOKSHELF */}
        <section className="shelf-tier" style={{ paddingBottom: '0' }}>
          <div className="shelf-header-row">
            <span className="brass-plaque">
              <Sparkles size={13} /> 案头精研手账 · 专属复盘典籍
            </span>
            <span className="shelf-hint">点词自动入生词本 · 选句一键入长难句本 · 作答自动生成 AI 诊断日志</span>
          </div>

          <div className="books-row tools-row">
            {/* 1. 生词本 */}
            <div className="book-slot">
              <button
                type="button"
                className="book-volume tool-book"
                style={{ background: 'linear-gradient(155deg, #8b2b23 0%, #571712 100%)' }}
                onClick={onOpenVocab}
              >
                <div className="book-inner-frame" />
                <div className="book-ribbon gold" />
                <div>
                  <div className="tool-book-icon">
                    <BookMarked size={20} />
                  </div>
                  <div className="tool-book-title">考研生词本</div>
                  <div className="tool-book-desc">
                    卷中点词自动收录，附考研核心义、熟词僻义警示、原句语境与翻卡自测
                  </div>
                </div>
                <div className="tool-book-stat">
                  <span>已收录 {summary.vocabCount} 词</span>
                  <span>已掌握 {summary.vocabMastered}</span>
                </div>
              </button>
            </div>

            {/* 2. 长难句本 */}
            <div className="book-slot">
              <button
                type="button"
                className="book-volume tool-book"
                style={{ background: 'linear-gradient(155deg, #1e523a 0%, #103222 100%)' }}
                onClick={onOpenSentences}
              >
                <div className="book-inner-frame" />
                <div className="book-ribbon gold" />
                <div>
                  <div className="tool-book-icon">
                    <BookOpen size={20} />
                  </div>
                  <div className="tool-book-title">长难句精析本</div>
                  <div className="tool-book-desc">
                    真题选句收藏，自动标亮从句结构、插入语、逻辑信号词与分步拆解
                  </div>
                </div>
                <div className="tool-book-stat">
                  <span>已收藏 {summary.sentencesCount} 句</span>
                  <span>句法精读 →</span>
                </div>
              </button>
            </div>

            {/* 3. AI 诊断与实力日志 */}
            <div className="book-slot">
              <button
                type="button"
                className="book-volume tool-book"
                style={{ background: 'linear-gradient(155deg, #1d3554 0%, #102036 100%)' }}
                onClick={onOpenAILog}
              >
                <div className="book-inner-frame" />
                <div className="book-ribbon" />
                <div>
                  <div className="tool-book-icon">
                    <BrainCircuit size={20} />
                  </div>
                  <div className="tool-book-title">AI 诊断与实力日志</div>
                  <div className="tool-book-desc">
                    全量作答明细、五维能力雷达、错因画像与考研英语二分数区间预测
                  </div>
                </div>
                <div className="tool-book-stat">
                  <span>{summary.levelBadge}</span>
                  <span>{summary.aiReportsCount} 份日志</span>
                </div>
              </button>
            </div>

            {/* 4. 十年高频词·同义替换宝典 */}
            <div className="book-slot">
              <button
                type="button"
                className="book-volume tool-book"
                style={{ background: 'linear-gradient(155deg, #8b6024 0%, #583a12 100%)' }}
                onClick={onOpenReference}
              >
                <div className="book-inner-frame" />
                <div>
                  <div className="tool-book-icon">
                    <Compass size={20} />
                  </div>
                  <div className="tool-book-title">十年高频词与同义替换宝典</div>
                  <div className="tool-book-desc">
                    仓库原版 210 核心词 · 75 组同义替换 · 148 常考词组 · 35 熟词僻义勾选版
                  </div>
                </div>
                <div className="tool-book-stat">
                  <span>14天循环背诵计划</span>
                  <span>查阅打卡 →</span>
                </div>
              </button>
            </div>

            {/* 5. 27石雷鹏作文冲刺背诵20篇 */}
            <div className="book-slot">
              <button
                type="button"
                className="book-volume tool-book"
                style={{ background: 'linear-gradient(155deg, #2d5144 0%, #19322a 100%)' }}
                onClick={onOpenEssays}
              >
                <div className="book-inner-frame" />
                <div className="book-ribbon gold" />
                <div>
                  <div className="tool-book-icon">
                    <BookOpen size={20} />
                  </div>
                  <div className="tool-book-title">27 石雷鹏作文冲刺 20 篇</div>
                  <div className="tool-book-desc">
                    10 篇小作文 + 10 篇大作文（含图表）+ 必背功能句 · 支持遮罩回译背诵与云端原书
                  </div>
                </div>
                <div className="tool-book-stat">
                  <span>新大纲含会议纪要/材料</span>
                  <span>背诵打卡 →</span>
                </div>
              </button>
            </div>
          </div>

          <div className="shelf-plank" />
        </section>
      </main>
    </div>
  );
};
