import type { HandbookTopic, QuizDataset, RawQuizQuestion } from './types';

export function normalizeSelection(keys: string[]): string[] {
  return [...new Set(keys.map((k) => k.toUpperCase()))].sort();
}

export function isAnswerCorrect(selected: string[], answer: string[]): boolean {
  const a = normalizeSelection(selected);
  const b = normalizeSelection(answer);
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

export function buildExplanationContent(
  q: RawQuizQuestion,
  topic: HandbookTopic | undefined
): {
  lead: string;
  xiaoCore: string;
  xiaoRef: string;
  plainAnalogy: string;
  isPhilosophy: boolean;
  category: string;
} {
  const optMap = new Map(q.options.map((o) => [o.key, o.text]));
  const ansStr = q.answer.join('、');
  const kindLabel = q.type === 'multi' ? '多选题' : '单选题';
  const matched = q.answer
    .map((k) => {
      const txt = optMap.get(k);
      return txt ? `${k}. ${txt}` : k;
    })
    .join('；');

  const lead =
    q.type === 'single'
      ? `本题为${kindLabel}，正确答案为 ${ansStr}（${optMap.get(q.answer[0]) ?? ''}）。`
      : `本题为${kindLabel}，正确选项为 ${ansStr}：${matched}。`;

  return {
    lead,
    xiaoCore: q.customAnalysis ?? topic?.core ?? '请结合肖秀荣背诵手册【上册】对应专题核心表述进行记忆与辨析。',
    xiaoRef: topic?.xiaoRef ?? '肖秀荣背诵手册【上册】· 马克思主义基本原理',
    plainAnalogy: q.customPlain ?? topic?.plainAnalogy ?? '',
    isPhilosophy: topic?.isPhilosophy ?? false,
    category: topic?.category ?? '马原综合',
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generate a random 40-question mock exam (20 single-choice + 20 multi-choice).
 */
export function generateRandom40Ids(dataset: QuizDataset): number[] {
  const singles = shuffle(dataset.questions.filter((q) => q.type === 'single'));
  const multis = shuffle(dataset.questions.filter((q) => q.type === 'multi'));
  const pickedSingles = singles.slice(0, 20).map((q) => q.id);
  const pickedMultis = multis.slice(0, 20).map((q) => q.id);
  return [...pickedSingles, ...pickedMultis];
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const PEN_COLORS = [
  { hex: '#24523e', label: '墨绿' },
  { hex: '#1d4ed8', label: '深蓝' },
  { hex: '#c84b31', label: '朱红' },
  { hex: '#1f2937', label: '石墨' },
];

export const HIGHLIGHTER_COLORS = [
  { hex: '#facc15', label: '暖黄' },
  { hex: '#86efac', label: '青绿' },
  { hex: '#fda4af', label: '浅粉' },
  { hex: '#93c5fd', label: '晴蓝' },
];

export const PEN_SIZES = [
  { size: 2.2, label: '细' },
  { size: 3.6, label: '中' },
  { size: 5.5, label: '粗' },
];

export const HIGHLIGHTER_SIZES = [
  { size: 14, label: '细' },
  { size: 22, label: '中' },
  { size: 32, label: '粗' },
];
