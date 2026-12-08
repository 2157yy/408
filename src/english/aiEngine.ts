import type {
  AIReport,
  AnalyticsData,
  AttemptRecord,
  DictEntryRaw,
  ExamPaper,
  QuestionLogEntry,
  UserStore,
} from './types';

const TYPE_LABELS: Record<string, string> = {
  cloze: '完形填空（词汇与逻辑）',
  reading_detail: '阅读 · 细节事实定位',
  reading_inference: '阅读 · 推理引申题',
  reading_main_idea: '阅读 · 主旨标题题',
  reading_attitude: '阅读 · 观点态度题',
  reading_vocab: '阅读 · 词义句意猜测',
  reading_example: '阅读 · 例证目的题',
  part_b_matching: '新题型 · 人物观点匹配',
  part_b_subheading: '新题型 · 段落小标题',
};

const YEAR_DIFFICULTY: Record<number, number> = {
  2017: 0.99,
  2018: 1.0,
  2019: 1.02,
  2020: 1.01,
  2021: 1.0,
  2022: 1.03,
  2023: 1.01,
  2024: 1.02,
  2025: 1.01,
  2026: 1.02,
};

const ERROR_PATTERNS = [
  {
    id: 'paraphrase',
    label: '同义替换识别盲区',
    keywords: ['同义', '改写', '转述', '对应', '复现'],
    advice: '精刷《十年高频词·同义替换宝典》75组高频替换，每做一篇阅读亲手勾画“原文表达 ↔ 正确项改写”。',
  },
  {
    id: 'logic',
    label: '篇章逻辑与转折让步误判',
    keywords: ['转折', '让步', '因果', '递进', '对比', '逻辑', '反差', '对照'],
    advice: '强化逻辑信号词（however / while / despite / instead / yield / stem from）敏感度，转折后必是作者核心态度。',
  },
  {
    id: 'distractor',
    label: '干扰项陷阱（偷换概念/无中生有/以偏概全）',
    keywords: ['干扰', '偷换', '曲解', '无依据', '未提', '相反', '矛盾', '夸大', '窄化', '以偏概全'],
    advice: '二刷错题时强制做“三项排错”：用红笔写出每个错项犯的是偷换主语、范围扩大、反向表述还是无中生有。',
  },
  {
    id: 'collocation',
    label: '完形固定搭配与熟词僻义失分',
    keywords: ['搭配', '固定', '短语', '介词', '词义', '熟词', '意为'],
    advice: '重点背诵《宝典》148个常考动词/介词短语与35个熟词僻义，切忌孤立背单词第一中文释义。',
  },
];

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export type ErrorHintSource =
  | Record<number, ExamPaper>
  | Record<string, Record<string, string>>
  | null
  | undefined;

function getExplanationHint(source: ErrorHintSource, year: number, qn: number): string {
  if (!source) return '';
  const entry = (source as Record<string, unknown>)[String(year)] ?? (source as Record<number, unknown>)[year];
  if (!entry || typeof entry !== 'object') return '';
  // Full ExamPaper shape
  if ('cloze' in entry) {
    const ex = entry as ExamPaper;
    if (qn <= 20) return ex.cloze.questions.find((q) => q.number === qn)?.explanation || '';
    if (qn <= 40) {
      for (const t of ex.readingPartA.texts) {
        const q = t.questions.find((qq) => qq.number === qn);
        if (q) return q.explanation || '';
      }
      return '';
    }
    return ex.readingPartB.items.find((it) => it.number === qn)?.explanation || '';
  }
  // Compact qHints map: { "1": "...", ... }
  return String((entry as Record<string, string>)[String(qn)] || '');
}

export function computeAnalytics(
  store: UserStore,
  hintSource?: ErrorHintSource,
  dictEntries?: Record<string, DictEntryRaw> | null
): AnalyticsData {
  const logs = store.questionLogs || [];
  const attempts = store.attempts || [];
  const vocabList = Object.values(store.vocab || {});
  const sentences = store.sentences || [];
  const targetScore = store.settings?.targetScore || 75;

  const latestByKey = new Map<string, QuestionLogEntry>();
  for (const log of logs) {
    latestByKey.set(`${log.year}-${log.questionNumber}`, log);
  }
  const latestLogs = [...latestByKey.values()];

  const totalAnsweredEvents = logs.length;
  const uniqueQuestionsDone = latestLogs.length;
  const totalCorrectEvents = logs.filter((l) => l.isCorrect).length;
  const latestCorrect = latestLogs.filter((l) => l.isCorrect).length;
  const overallAccuracy = uniqueQuestionsDone > 0 ? latestCorrect / uniqueQuestionsDone : 0;

  const sectionStats = {
    cloze: { label: '完形填空 (1-20)', correct: 0, total: 0, maxPoints: 10, weight: 0.5 },
    readingA: { label: '阅读 Part A (21-40)', correct: 0, total: 0, maxPoints: 40, weight: 2.0 },
    readingB: { label: '新题型 Part B (41-45)', correct: 0, total: 0, maxPoints: 10, weight: 2.0 },
  };

  const subtypeStats: Record<string, { type: string; label: string; correct: number; total: number; accuracy: number | null }> = {};
  for (const [k, label] of Object.entries(TYPE_LABELS)) {
    subtypeStats[k] = { type: k, label, correct: 0, total: 0, accuracy: null };
  }

  const errorCounts: Record<string, { id: string; label: string; keywords: string[]; advice: string; count: number; samples: string[] }> = {};
  for (const ep of ERROR_PATTERNS) {
    errorCounts[ep.id] = { ...ep, count: 0, samples: [] };
  }

  for (const log of latestLogs) {
    const qn = log.questionNumber;
    if (qn <= 20) {
      sectionStats.cloze.total++;
      if (log.isCorrect) sectionStats.cloze.correct++;
    } else if (qn <= 40) {
      sectionStats.readingA.total++;
      if (log.isCorrect) sectionStats.readingA.correct++;
    } else {
      sectionStats.readingB.total++;
      if (log.isCorrect) sectionStats.readingB.correct++;
    }

    const st = log.questionType || (qn <= 20 ? 'cloze' : qn <= 40 ? 'reading_detail' : 'part_b_matching');
    if (subtypeStats[st]) {
      subtypeStats[st].total++;
      if (log.isCorrect) subtypeStats[st].correct++;
    }

    if (!log.isCorrect) {
      const expText = getExplanationHint(hintSource, log.year, qn);
      let matched = false;
      for (const ep of ERROR_PATTERNS) {
        if (ep.keywords.some((kw) => expText.includes(kw))) {
          errorCounts[ep.id].count++;
          if (errorCounts[ep.id].samples.length < 4) {
            errorCounts[ep.id].samples.push(`${log.year}年 Q${qn}`);
          }
          matched = true;
          break;
        }
      }
      if (!matched) {
        const fallback = qn <= 20 ? 'collocation' : 'distractor';
        errorCounts[fallback].count++;
        if (errorCounts[fallback].samples.length < 4) {
          errorCounts[fallback].samples.push(`${log.year}年 Q${qn}`);
        }
      }
    }
  }

  for (const item of Object.values(subtypeStats)) {
    item.accuracy = item.total > 0 ? Math.round((item.correct / item.total) * 100) : null;
  }

  const vocabTotal = vocabList.length;
  const vocabMastered = vocabList.filter((v) => v.mastery === 'mastered').length;
  const vocabHighFreqLookups = vocabList.filter((v) => Boolean(v.isHighFreq || dictEntries?.[v.word]?.isHighFreq)).length;
  const vocabSecondaryTraps = vocabList.filter((v) => Boolean(v.isSecondaryTrap || dictEntries?.[v.word]?.secondaryTrap)).length;

  const clozeRate = sectionStats.cloze.total > 0 ? sectionStats.cloze.correct / sectionStats.cloze.total : overallAccuracy * 0.85;
  const readingARate = sectionStats.readingA.total > 0 ? sectionStats.readingA.correct / sectionStats.readingA.total : overallAccuracy;
  const readingBRate = sectionStats.readingB.total > 0 ? sectionStats.readingB.correct / sectionStats.readingB.total : Math.min(0.95, overallAccuracy * 1.08);

  const doneYears = [...new Set(latestLogs.map((l) => l.year))];
  const avgDiff = doneYears.length > 0
    ? doneYears.reduce((acc, y) => acc + (YEAR_DIFFICULTY[y] || 1.0), 0) / doneYears.length
    : 1.0;

  const estCloze = round1(Math.min(10, clozeRate * 10 * avgDiff));
  const estReadingA = round1(Math.min(40, readingARate * 40 * avgDiff));
  const estReadingB = round1(Math.min(10, readingBRate * 10 * avgDiff));
  const estObjective = round1(estCloze + estReadingA + estReadingB);

  const vocabBonus = vocabTotal > 0 ? (vocabMastered / vocabTotal) * 1.8 : 0;
  const sentenceBonus = Math.min(1.5, sentences.length * 0.15);
  const subjRate = uniqueQuestionsDone > 0
    ? Math.min(0.88, Math.max(0.42, 0.48 + readingARate * 0.34 + clozeRate * 0.08))
    : 0;
  const estTranslation = uniqueQuestionsDone > 0 ? round1(Math.min(14, 15 * subjRate + sentenceBonus * 0.4)) : 0;
  const estWriting = uniqueQuestionsDone > 0 ? round1(Math.min(22.5, 25 * subjRate + vocabBonus * 0.5)) : 0;
  const predictedTotal = uniqueQuestionsDone > 0 ? round1(Math.min(96, estObjective + estTranslation + estWriting)) : 0;

  const sampleConfidence = Math.min(1, uniqueQuestionsDone / 135);
  const margin = uniqueQuestionsDone > 0 ? round1(6.5 - sampleConfidence * 4.0) : 0;
  const predictedRange: [number, number] = uniqueQuestionsDone > 0
    ? [Math.max(25, Math.round(predictedTotal - margin)), Math.min(97, Math.round(predictedTotal + margin))]
    : [0, 0];

  let levelTitle = '尚未开卷';
  let levelBadge = '待评估';
  if (uniqueQuestionsDone > 0) {
    if (predictedTotal >= 82) { levelTitle = '清北复交冲刺梯队（顶尖水平）'; levelBadge = 'S 级 · 稳冲 82+'; }
    else if (predictedTotal >= 74) { levelTitle = '985/热门专硕高分梯队（优秀水平）'; levelBadge = 'A 级 · 稳过 75 线'; }
    else if (predictedTotal >= 64) { levelTitle = '211/双一流稳健梯队（良好水平）'; levelBadge = 'B+ 级 · 稳超 A 区线'; }
    else if (predictedTotal >= 52) { levelTitle = '国家线冲刺梯队（基础待固）'; levelBadge = 'B 级 · 稳抓核心分'; }
    else { levelTitle = '夯实基础起步阶段（亟需补漏）'; levelBadge = 'C 级 · 重点补词汇'; }
  }

  const higherOrderTypes = ['reading_inference', 'reading_main_idea', 'reading_attitude', 'reading_vocab', 'reading_example'];
  let hoCorrect = 0;
  let hoTotal = 0;
  for (const t of higherOrderTypes) {
    hoCorrect += subtypeStats[t].correct;
    hoTotal += subtypeStats[t].total;
  }
  const detailStats = subtypeStats.reading_detail;

  const vocabRadar = vocabTotal === 0
    ? Math.round(overallAccuracy * 100)
    : Math.min(100, Math.round(overallAccuracy * 70 + (vocabMastered / Math.max(1, vocabTotal)) * 30));

  const radar = [
    { axis: '完形逻辑与搭配', score: sectionStats.cloze.total > 0 ? Math.round(clozeRate * 100) : Math.round(overallAccuracy * 85) },
    { axis: '阅读细节定位', score: detailStats.total > 0 ? Math.round((detailStats.correct / detailStats.total) * 100) : Math.round(readingARate * 100) },
    { axis: '高阶推理与主旨', score: hoTotal > 0 ? Math.round((hoCorrect / hoTotal) * 100) : Math.round(readingARate * 92) },
    { axis: '新题型篇章匹配', score: sectionStats.readingB.total > 0 ? Math.round(readingBRate * 100) : Math.round(overallAccuracy * 95) },
    { axis: '考研词句掌控力', score: uniqueQuestionsDone > 0 ? vocabRadar : 0 },
  ];

  const yearTrend: AnalyticsData['yearTrend'] = [];
  for (let y = 2017; y <= 2026; y++) {
    const yAttempts = attempts.filter((a) => a.year === y);
    const yLatestLogs = latestLogs.filter((l) => l.year === y);
    if (yLatestLogs.length === 0) continue;
    const ptsEarned = yLatestLogs.reduce((acc, l) => acc + (l.isCorrect ? (l.questionNumber <= 20 ? 0.5 : 2) : 0), 0);
    const ptsPossible = yLatestLogs.reduce((acc, l) => acc + (l.questionNumber <= 20 ? 0.5 : 2), 0);
    const projected60 = ptsPossible > 0 ? round1((ptsEarned / ptsPossible) * 60) : 0;
    yearTrend.push({
      year: y,
      attemptsCount: yAttempts.length,
      answeredCount: yLatestLogs.length,
      correctCount: yLatestLogs.filter((l) => l.isCorrect).length,
      accuracy: Math.round((yLatestLogs.filter((l) => l.isCorrect).length / yLatestLogs.length) * 100),
      scoreEarned: round1(ptsEarned),
      scorePossible: round1(ptsPossible),
      projected60,
    });
  }

  const topErrors = Object.values(errorCounts)
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count)
    .map(({ id, label, count, samples, advice }) => ({ id, label, count, samples, advice }));

  return {
    totalAnsweredEvents,
    uniqueQuestionsDone,
    totalCorrectEvents,
    latestCorrect,
    overallAccuracy: Math.round(overallAccuracy * 100),
    targetScore,
    predictedTotal,
    predictedRange,
    sampleConfidence: Math.round(sampleConfidence * 100),
    levelTitle,
    levelBadge,
    scoreBreakdown: {
      cloze: estCloze,
      readingA: estReadingA,
      readingB: estReadingB,
      objective: estObjective,
      translation: estTranslation,
      writing: estWriting,
    },
    sectionStats,
    subtypeStats: Object.values(subtypeStats),
    radar,
    yearTrend,
    topErrors,
    vocabSummary: {
      total: vocabTotal,
      mastered: vocabMastered,
      unmastered: vocabTotal - vocabMastered,
      highFreqCount: vocabHighFreqLookups,
      secondaryTrapCount: vocabSecondaryTraps,
    },
    sentencesCount: sentences.length,
  };
}

function buildLocalMentorNarrative(analytics: AnalyticsData, latestAttempt: AttemptRecord | null) {
  if (analytics.uniqueQuestionsDone === 0) {
    return {
      headline: '书架已就绪，静候您的第一套真题实战记录',
      summary: '您目前尚未提交任何真题作答。建议先从 2017 或 2018 年真题入手，限时 90 分钟完成客观题（1–45 题），提交后我将以 30 年考研英语命题研究视角为您生成首份全方位诊断日志与分数预测。',
      strengths: ['十年真题（2017–2026）与 450 题逐题详解已全部装载完成。'],
      weaknesses: ['暂无作答样本，完成任意一篇阅读或整卷即可启动能力画像。'],
      prescription: [
        '第一阶段（摸底）：点开 2017 年真题，关闭译文独立完成 Text 1–4（20 题），记录生词与长难句。',
        '第二阶段（精读）：交卷解锁译文后逐段精读，将卡壳句子一键收入《长难句精析本》。',
      ],
    };
  }

  const gap = round1(analytics.predictedTotal - analytics.targetScore);
  const gapStr = gap >= 0
    ? `当前预测总分已领先您的目标线（${analytics.targetScore}分）约 ${gap} 分，整体态势稳健。`
    : `距您的目标分（${analytics.targetScore}分）尚有约 ${Math.abs(gap)} 分提分空间，重点抓阅读 Part A 与高频错题即可快速补齐。`;

  const triggerNote = latestAttempt
    ? `本次触发自【${latestAttempt.year}年 · ${latestAttempt.scopeLabel}】提交：本轮作答 ${latestAttempt.totalQuestions} 题，答对 ${latestAttempt.correctCount} 题（正确率 ${latestAttempt.accuracy}%，实得 ${latestAttempt.scoreEarned}/${latestAttempt.scorePossible} 分）。`
    : `基于您累计已完成的 ${analytics.uniqueQuestionsDone} 道真题（共 ${analytics.totalAnsweredEvents} 次答题记录）进行全量复盘。`;

  const headline = `当前预测考研英语（二）总分 ${analytics.predictedRange[0]}–${analytics.predictedRange[1]} 分 · ${analytics.levelBadge}`;
  const summary = `${triggerNote} 综合近十年真题难度系数、各题型得分结构及生词本查词密度测算，您目前客观题等效得分约 ${analytics.scoreBreakdown.objective}/60 分，叠加翻译（约 ${analytics.scoreBreakdown.translation}/15）与大小作文（约 ${analytics.scoreBreakdown.writing}/25），全卷预测得分约为 ${analytics.predictedTotal} 分（可信度 ${analytics.sampleConfidence}%）。${gapStr}`;

  const sortedRadar = [...analytics.radar].sort((a, b) => b.score - a.score);
  const strengths: string[] = [];
  const weaknesses: string[] = [];

  if (sortedRadar[0].score >= 70) {
    strengths.push(`【优势板块】${sortedRadar[0].axis}表现突出（能力值 ${sortedRadar[0].score}/100），具备扎实拿分底气。`);
  }
  if (analytics.sectionStats.readingA.total > 0 && analytics.sectionStats.readingA.correct / analytics.sectionStats.readingA.total >= 0.75) {
    strengths.push(`【阅读基本盘稳】得阅读者得考研英语天下，您的 Part A 阅读正确率达到 ${Math.round((analytics.sectionStats.readingA.correct / analytics.sectionStats.readingA.total) * 100)}%。`);
  }
  if (analytics.vocabSummary.mastered >= 5) {
    strengths.push(`【词汇复盘习惯良好】生词本已累计消化掌握 ${analytics.vocabSummary.mastered}/${analytics.vocabSummary.total} 词。`);
  }
  if (strengths.length === 0) {
    strengths.push(`【启动执行力强】已完成 ${analytics.uniqueQuestionsDone} 题实战定位，正处于快速提分黄金窗口期。`);
  }

  const weakRadar = sortedRadar[sortedRadar.length - 1];
  weaknesses.push(`【首要短板】${weakRadar.axis}目前相对偏弱（能力值 ${weakRadar.score}/100），是下一阶段提分性价比最高的突破口。`);

  if (analytics.topErrors.length > 0) {
    const topErr = analytics.topErrors[0];
    weaknesses.push(`【高频病因】错题解析统计显示“${topErr.label}”出现 ${topErr.count} 次（如 ${topErr.samples.join('、')}），需针对性纠偏。`);
  }
  if (analytics.vocabSummary.secondaryTrapCount > 0) {
    weaknesses.push(`【熟词僻义预警】您在阅读中点击查询了 ${analytics.vocabSummary.secondaryTrapCount} 个考研高频“熟词僻义”词，切记按考研学术语境重新记义！`);
  }

  const prescription: string[] = [];
  if (analytics.topErrors.length > 0) {
    prescription.push(`错因攻坚：${analytics.topErrors[0].advice}`);
  }
  if (analytics.vocabSummary.unmastered > 0) {
    prescription.push(`生词清零：打开书架上的《考研生词本》，优先复习待掌握的 ${analytics.vocabSummary.unmastered} 个真题生词（其中 ${analytics.vocabSummary.highFreqCount} 个属十年高频核心词）。`);
  }
  if (analytics.sentencesCount > 0) {
    prescription.push(`长难句精析：打开《长难句精析本》复盘已收藏的 ${analytics.sentencesCount} 个真题长难句，练习遮住译文口头顺译主干。`);
  } else {
    prescription.push('长难句积累：精读错题所在段落时，切换“选句收藏”模式，将看不懂的嵌套长句收入《长难句精析本》反复拆解。');
  }
  if (analytics.uniqueQuestionsDone < 90) {
    prescription.push(`扩大样本：当前已做 ${analytics.uniqueQuestionsDone}/450 题（预测可信度 ${analytics.sampleConfidence}%），建议继续完成 2–3 套整卷真题以将预测误差收窄至 ±2.5 分内。`);
  } else {
    prescription.push('二刷提质：对正确率低于 70% 的年份开启“重新二刷”，严格限时并遮蔽译文检验真实吸收度。');
  }

  return { headline, summary, strengths, weaknesses, prescription };
}

async function enhanceWithExternalLLM(settings: UserStore['settings'], analytics: AnalyticsData): Promise<string | null> {
  const apiKey = settings?.aiApiKey || '';
  const provider = settings?.aiProvider || 'local';
  if (!apiKey || provider === 'local') return null;

  const prompt = `你是一位深耕考研英语（二）教学与命题研究30年的名师。请根据以下考生的真实刷题数据，用简洁、犀利、温暖且可执行的中文写一段 220 字以内的“30年名师专属点评与冲刺建议”（只输出纯段落文本，不要Markdown标题）：
- 已完成真题数：${analytics.uniqueQuestionsDone}/450 题，综合正确率 ${analytics.overallAccuracy}%
- 预测考研英语二总分：${analytics.predictedTotal} 分（区间 ${analytics.predictedRange[0]}-${analytics.predictedRange[1]}，目标 ${analytics.targetScore} 分）
- 能力雷达：${analytics.radar.map((r) => `${r.axis}:${r.score}`).join('；')}
- 高频错因：${analytics.topErrors.slice(0, 2).map((e) => `${e.label}(${e.count}次, 如${e.samples.join(',')})`).join('；') || '暂无错题'}
- 生词本：${analytics.vocabSummary.total} 词（已掌握 ${analytics.vocabSummary.mastered}，含熟词僻义 ${analytics.vocabSummary.secondaryTrapCount} 个）
- 长难句本：${analytics.sentencesCount} 句`;

  try {
    if (provider === 'gemini') {
      const model = settings.aiModel || 'gemini-2.5-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        }
      );
      if (!resp.ok) return null;
      const data = await resp.json();
      return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }
    if (provider === 'openai') {
      const model = settings.aiModel || 'gpt-4o-mini';
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.5 }),
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      return data?.choices?.[0]?.message?.content?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function generateAIDiagnosticReport(
  store: UserStore,
  hintSource?: ErrorHintSource,
  dictEntries?: Record<string, DictEntryRaw> | null,
  latestAttempt: AttemptRecord | null = null
): Promise<AIReport> {
  const analytics = computeAnalytics(store, hintSource, dictEntries);
  const localNarrative = buildLocalMentorNarrative(analytics, latestAttempt);
  const llmNote = await enhanceWithExternalLLM(store.settings, analytics);

  return {
    id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    attemptId: latestAttempt?.id,
    createdAt: new Date().toISOString(),
    trigger: latestAttempt
      ? `${latestAttempt.year}年 · ${latestAttempt.scopeLabel}（第${latestAttempt.round}刷）`
      : '手动触发全量实力诊断',
    engine: llmNote ? '30年考研名师引擎 + 在线大模型增强' : '30年考研英语二名师诊断引擎',
    predictedTotal: analytics.predictedTotal,
    predictedRange: analytics.predictedRange,
    levelBadge: analytics.levelBadge,
    levelTitle: analytics.levelTitle,
    uniqueQuestionsDone: analytics.uniqueQuestionsDone,
    overallAccuracy: analytics.overallAccuracy,
    scoreBreakdown: analytics.scoreBreakdown,
    radar: analytics.radar,
    topErrors: analytics.topErrors.slice(0, 3),
    ...localNarrative,
    mentorBonusNote: llmNote || undefined,
  };
}
