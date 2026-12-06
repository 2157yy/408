import type { SentenceAnalysis } from './types';

const CLAUSE_PATTERNS = [
  {
    type: 'concession',
    label: '让步/对比逻辑',
    color: '#9b3d2c',
    regex: /\b(although|though|even though|while|whereas|despite|in spite of|however|nevertheless|yet|rather than|instead of|by contrast|on the contrary)\b/gi,
    tip: '考研黄金考点：让步/转折句的语义重心几乎总在主句或转折词之后，阅读定位时须紧盯后半句！',
  },
  {
    type: 'attributive',
    label: '定语从句/修饰结构',
    color: '#2b5b84',
    regex: /\b(which|who|whom|whose|where|in which|for which|by which|of which)\b/gi,
    tip: '翻译与读解策略：先划掉关系词引导的修饰成分提取主干，再把长定语前置或拆成独立短句翻译。',
  },
  {
    type: 'causal',
    label: '因果/条件/目的结构',
    color: '#3a6b4c',
    regex: /\b(because|since|therefore|thus|hence|consequently|as a result|so that|in order to|unless|provided that|if|whether)\b/gi,
    tip: '细节题高频出题点：明确因果方向，警惕干扰项“因果倒置”或把局部条件夸大为唯一条件。',
  },
  {
    type: 'noun_clause',
    label: '名词性从句 (宾/主/表/同位)',
    color: '#6b4c8a',
    regex: /\b(suggests? that|shows? that|argues? that|claims? that|holds? that|believes? that|finds? that|found that|notes? that|points? out that|means? that|is that|fact that|idea that|possibility that|evidence that|belief that)\b/gi,
    tip: '观点/论据定位标志：that 后接作者或专家核心论断，是阅读判断正误的直接依据。',
  },
  {
    type: 'parenthetical',
    label: '插入语/破折号解释',
    color: '#9c6b19',
    regex: /(—[^—]{4,}—|,\s*(?:however|in fact|for example|for instance|by contrast|say|says [A-Z][a-z]+|he says|she says|he notes|she notes|as a result|in other words|of course|to be honest|indeed)\s*,)/gi,
    tip: '长难句拆解第一步：先跳过破折号或双逗号间的插入语，直接把前后断裂的主谓宾连成完整主干！',
  },
  {
    type: 'participle',
    label: '非谓语/分词/被动结构',
    color: '#5b5347',
    regex: /\b(?:making it|leaving [a-z]+|leading to|resulting in|based on|designed to|built on|characterized by|associated with|attributed to|compared with|considering|failing to|acknowledging|assuming)\b/gi,
    tip: '分词短语常表伴随结果、原因或后置定语，英译汉时常转化为顺译的并列小句。',
  },
];

export function analyzeSentence(sentence: string): SentenceAnalysis {
  const clean = (sentence || '').trim();
  const words = clean.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [];
  const wordCount = words.length;

  const features: SentenceAnalysis['features'] = [];
  const highlights: SentenceAnalysis['highlights'] = [];

  for (const rule of CLAUSE_PATTERNS) {
    const matches: string[] = [];
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(clean)) !== null) {
      matches.push(m[0]);
      highlights.push({
        start: m.index,
        end: m.index + m[0].length,
        text: m[0],
        type: rule.type,
        label: rule.label,
        color: rule.color,
      });
    }
    if (matches.length > 0) {
      features.push({
        type: rule.type,
        label: rule.label,
        color: rule.color,
        matches: [...new Set(matches.map((x) => x.trim()))],
        tip: rule.tip,
      });
    }
  }

  const commaCount = (clean.match(/,/g) || []).length;
  const dashCount = (clean.match(/—|--/g) || []).length;
  const colonSemiCount = (clean.match(/[:;]/g) || []).length;
  const longWords = words.filter((w) => w.length >= 9).length;

  let score = 1;
  if (wordCount >= 18) score += 1;
  if (wordCount >= 28) score += 1;
  if (features.length >= 2 || dashCount >= 1 || colonSemiCount >= 1) score += 1;
  if (wordCount >= 36 || features.length >= 3 || (commaCount >= 3 && longWords >= 4)) score += 1;
  const difficulty = Math.min(5, Math.max(1, score));

  const steps: string[] = [];
  if (dashCount > 0 || features.some((f) => f.type === 'parenthetical')) {
    steps.push('【去枝叶】先括号跳过破折号或双逗号插入语，把断成两截的主干直接拼读。');
  }
  if (features.some((f) => f.type === 'concession')) {
    steps.push('【抓逻辑】句中含转折/让步信号词，重点聚焦主句或转折后的核心立场。');
  }
  if (features.some((f) => f.type === 'attributive')) {
    steps.push('【切从句】标出定语从句边界，先读懂先行词所在主句，再回看修饰细节。');
  }
  if (features.some((f) => f.type === 'noun_clause')) {
    steps.push('【锁观点】关注“动词/名词 + that”引导的核心观点内容，常对应阅读题干答案句。');
  }
  if (colonSemiCount > 0) {
    steps.push('【看标点】冒号/分号后通常是对前文抽象概念的具体解释或同义复现。');
  }
  if (steps.length === 0) {
    steps.push('【提主干】先定位全句主语与核心谓语动词，再按意群顺序串联介词短语与修饰成分。');
  }

  highlights.sort((a, b) => a.start - b.start || b.end - a.end);
  const mergedHighlights: SentenceAnalysis['highlights'] = [];
  let lastEnd = -1;
  for (const h of highlights) {
    if (h.start >= lastEnd) {
      mergedHighlights.push(h);
      lastEnd = h.end;
    }
  }

  return {
    wordCount,
    difficulty,
    commaCount,
    longWordCount: longWords,
    features,
    steps,
    highlights: mergedHighlights,
  };
}
