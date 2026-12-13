export type QuestionKind = 'single' | 'multi';

export interface QuizOption {
  key: string;
  text: string;
}

export interface HandbookTopic {
  id: string;
  category: string;
  isPhilosophy: boolean;
  xiaoRef: string;
  core: string;
  plainAnalogy: string;
}

export interface RawQuizQuestion {
  id: number;
  type: QuestionKind;
  topicId: string;
  stem: string;
  options: QuizOption[];
  answer: string[];
  customAnalysis?: string;
  customPlain?: string;
}

export interface QuizDataset {
  version: number;
  total: number;
  handbook: string;
  topics: Record<string, HandbookTopic>;
  questions: RawQuizQuestion[];
}

export type NoteTool = 'choice' | 'pen' | 'highlighter' | 'eraser';

export interface NormalizedPoint {
  x: number; // 0..1 relative to canvas width
  y: number; // 0..1 relative to canvas height
}

export interface NoteStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  size: number; // base width in CSS px at 800px reference width
  points: NormalizedPoint[];
}

export type AnswerVisibilityMode = 'after-answer' | 'show-all';

export interface AnswerAttempt {
  selected: string[];
  submitted: boolean;
  isCorrect: boolean;
  answeredAt: number;
}

export interface WrongRecord {
  questionId: number;
  wrongCount: number;
  lastWrong: string[];
  lastAt: number;
}

export interface RoundHistoryItem {
  round: number;
  completedAt: number;
  total: number;
  answered: number;
  correct: number;
}

export interface MarxismStudyState {
  round: number;
  round1SeenIds: number[];
  round1Completed: boolean;
  roundAnswers: Record<number, AnswerAttempt>;
  wrongMap: Record<number, WrongRecord>;
  historyRounds: RoundHistoryItem[];
  answerVisibility: AnswerVisibilityMode;
  lastQuestionId: number;
}

export interface MockExamSession {
  id: string;
  createdAt: number;
  questionIds: number[];
  answers: Record<number, string[]>;
  submitted: boolean;
  submittedAt?: number;
  durationSec: number;
  score?: number;
}

export interface MockExamHistory {
  id: string;
  createdAt: number;
  total: number;
  score: number;
  durationSec: number;
}
