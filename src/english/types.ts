export interface ExamOption {
  label: string;
  text: string;
}

export interface ClozeQuestion {
  number: number;
  options: ExamOption[];
  answer: string;
  explanation: string;
  questionType: string;
}

export interface ReadingQuestion {
  number: number;
  stem: string;
  options: ExamOption[];
  answer: string;
  explanation: string;
  questionType: string;
}

export interface ReadingText {
  id: string;
  index: number;
  label: string;
  topicTitle: string;
  paragraphs: string[];
  translations: string[];
  questions: ReadingQuestion[];
}

export interface PartBItem {
  number: number;
  prompt?: string;
  paragraphs?: string[];
  translations?: string[];
  answer: string;
  explanation: string;
  questionType: string;
}

export interface ReadingPartB {
  type: 'matching' | 'subheading';
  directions: string;
  paragraphs?: string[];
  translations?: string[];
  introParagraphs?: string[];
  introTranslations?: string[];
  choices: ExamOption[];
  items: PartBItem[];
  extraNote?: string;
}

export interface ExamPaper {
  year: number;
  title: string;
  pdfFilename: string;
  summaryTopics: string[];
  cloze: {
    directions: string;
    topicTitle: string;
    theme: string;
    paragraphs: string[];
    translations: string[];
    questions: ClozeQuestion[];
  };
  readingPartA: {
    directions: string;
    texts: ReadingText[];
  };
  readingPartB: ReadingPartB;
  translation: {
    number: number;
    directions: string;
    paragraphs: string[];
    referenceTranslation: string[];
  };
  writing: {
    partA: {
      number: number;
      directionsLines: string[];
    };
    partB: {
      number: number;
      directionsLines: string[];
      chartImage: string;
      chartTitle: string;
    };
  };
}

export interface ExamShelfItem {
  year: number;
  title: string;
  clozeTitle: string;
  summaryTopics: string[];
  partBType: 'matching' | 'subheading';
  chartTitle: string;
  pdfUrl: string;
  stats: {
    draftAnswered: number;
    submittedUniqueCount: number;
    attemptsCount: number;
    fullAttemptsCount: number;
    latestScore: {
      earned: number;
      possible: number;
      accuracy: number;
      scope: string;
    } | null;
    bestFullScore: number | null;
    hasUnlockedAnyTranslation: boolean;
    unlockedScopes: string[];
  };
}

export interface LibrarySummary {
  vocabCount: number;
  vocabMastered: number;
  sentencesCount: number;
  totalQuestionsDone: number;
  totalAttempts: number;
  predictedTotal: number;
  predictedRange: [number, number];
  levelBadge: string;
  aiReportsCount: number;
  targetScore: number;
}

export interface ExamDraft {
  answers: Record<string, string>;
  subjective: {
    translation: string;
    writingA: string;
    writingB: string;
  };
  eliminated: Record<string, string[]>;
  flagged: number[];
  elapsedSeconds: number;
  submittedScopes: Record<string, string>;
  updatedAt?: string;
}

export interface AttemptDetail {
  questionNumber: number;
  userAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
  points: number;
  section: string;
  questionType: string;
}

export interface AttemptRecord {
  id: string;
  year: number;
  scope: string;
  scopeLabel: string;
  round: number;
  submittedAt: string;
  elapsedSeconds: number;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  accuracy: number;
  scoreEarned: number;
  scorePossible: number;
  details: AttemptDetail[];
}

export interface DictEntryRaw {
  pos: string;
  meaning: string;
  tip?: string;
  isHighFreq?: boolean;
  freqGroup?: string;
  kaoyanCore?: string;
  collocation?: string;
  secondaryTrap?: {
    common: string;
    kaoyan: string;
    example: string;
  };
  synonyms?: {
    concept: string;
    words: string[];
    note: string;
  }[];
  phrases?: {
    phrase: string;
    meaning: string;
    example: string;
  }[];
  logicRole?: {
    relation: string;
    tip: string;
  };
  attitudeRole?: string;
}

export interface MatchedPhrase {
  phrase: string;
  surface: string;
  meaning: string;
  group: string;
  example?: string;
  inVocab?: boolean;
}

export interface DictResult extends DictEntryRaw {
  word: string;
  lemma: string;
  displayWord?: string;
  parts?: DictResult[];
  inVocab?: boolean;
  isPhrase?: boolean;
  phraseGroup?: string;
  matchedPhrases?: MatchedPhrase[];
}

export interface VocabItem {
  word: string;
  surfaceForm: string;
  pos: string;
  meaning: string;
  kaoyanCore?: string;
  tip?: string;
  isHighFreq: boolean;
  isSecondaryTrap: boolean;
  mastery: 'new' | 'learning' | 'mastered';
  starred: boolean;
  note: string;
  clickCount: number;
  reviewCount: number;
  createdAt: string;
  lastClickedAt: string;
  lastReviewedAt?: string;
  contexts: {
    year: number;
    sectionLabel: string;
    sentence: string;
    surface?: string;
  }[];
  dict?: DictResult;
}

export interface SentenceAnalysis {
  wordCount: number;
  difficulty: number;
  commaCount: number;
  longWordCount: number;
  features: {
    type: string;
    label: string;
    color: string;
    matches: string[];
    tip: string;
  }[];
  steps: string[];
  highlights: {
    start: number;
    end: number;
    text: string;
    type: string;
    label: string;
    color: string;
  }[];
}

export interface SentenceItem {
  id: string;
  sentence: string;
  year: number | null;
  sectionId: string;
  sectionLabel: string;
  paragraphIndex: number | null;
  paragraphTranslation: string;
  note: string;
  mastered: boolean;
  starred: boolean;
  analysis: SentenceAnalysis;
  createdAt: string;
}

export interface QuestionLogEntry {
  id: string;
  attemptId: string;
  timestamp: string;
  year: number;
  round: number;
  section: string;
  questionNumber: number;
  questionType: string;
  userAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface AIReport {
  id: string;
  attemptId?: string;
  createdAt: string;
  trigger: string;
  engine: string;
  predictedTotal: number;
  predictedRange: [number, number];
  levelBadge: string;
  levelTitle: string;
  uniqueQuestionsDone: number;
  overallAccuracy: number;
  scoreBreakdown: {
    cloze: number;
    readingA: number;
    readingB: number;
    objective: number;
    translation: number;
    writing: number;
  };
  radar: { axis: string; score: number }[];
  topErrors: { id: string; label: string; count: number; samples: string[]; advice: string }[];
  headline: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  prescription: string[];
  mentorBonusNote?: string;
}

export interface AnalyticsData {
  totalAnsweredEvents: number;
  uniqueQuestionsDone: number;
  totalCorrectEvents: number;
  latestCorrect: number;
  overallAccuracy: number;
  targetScore: number;
  predictedTotal: number;
  predictedRange: [number, number];
  sampleConfidence: number;
  levelTitle: string;
  levelBadge: string;
  scoreBreakdown: {
    cloze: number;
    readingA: number;
    readingB: number;
    objective: number;
    translation: number;
    writing: number;
  };
  sectionStats: Record<string, { label: string; correct: number; total: number; maxPoints: number; weight: number }>;
  subtypeStats: { type: string; label: string; correct: number; total: number; accuracy: number | null }[];
  radar: { axis: string; score: number }[];
  yearTrend: {
    year: number;
    attemptsCount: number;
    answeredCount: number;
    correctCount: number;
    accuracy: number;
    scoreEarned: number;
    scorePossible: number;
    projected60: number;
  }[];
  topErrors: { id: string; label: string; count: number; samples: string[]; advice: string }[];
  vocabSummary: {
    total: number;
    mastered: number;
    unmastered: number;
    highFreqCount: number;
    secondaryTrapCount: number;
  };
  sentencesCount: number;
}

export interface KaoyanReference {
  coreWords: { word: string; pos: string; meaning: string; collocation: string; group: string }[];
  synonyms: { concept: string; words: string[]; note: string; group: string }[];
  realParaphrases: { source: string; original: string; paraphrase: string }[];
  phrases: { phrase: string; meaning: string; example: string; group: string }[];
  secondaryMeanings: { word: string; commonMeaning: string; kaoyanMeaning: string; example: string }[];
  logicWords: { relation: string; words: string[]; tip: string }[];
  attitudeWords: { category: string; words: string[] }[];
  studyPlan: { day: string; task: string; reviewMethod: string }[];
}

export interface UserStore {
  version: number;
  settings: {
    targetScore: number;
    examTrack: string;
    aiProvider: 'local' | 'openai' | 'gemini';
    aiApiKey: string;
    aiModel: string;
  };
  drafts: Record<string, ExamDraft>;
  unlockedTranslations: Record<string, string[]>;
  attempts: AttemptRecord[];
  questionLogs: QuestionLogEntry[];
  vocab: Record<string, VocabItem>;
  sentences: SentenceItem[];
  aiReports: AIReport[];
  referenceChecks: Record<string, boolean>;
}
