// Types shared by the server and the client. Keep this file free of runtime
// dependencies so both sides can import it.

export const LEVELS = ['foundation', 'beginner', 'intermediate', 'advanced', 'expert'] as const;
export type Level = (typeof LEVELS)[number];

export const MODES = [
  'learn',
  'practice',
  'socratic',
  'homework',
  'exam',
  'revision',
  'challenge',
  'visual',
  'language',
] as const;
export type Mode = (typeof MODES)[number];

export const PHASES = [
  'diagnose',
  'explain',
  'demonstrate',
  'practice',
  'evaluate',
  'feedback',
  'adapt',
  'consolidate',
] as const;
export type Phase = (typeof PHASES)[number];

export const AGE_GROUPS = ['under13', '13to17', 'adult'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

export const TEACHING_STYLES = ['step_by_step', 'visual', 'examples_first', 'socratic', 'concise'] as const;
export type TeachingStyle = (typeof TEACHING_STYLES)[number];

export type UiLanguage = 'en' | 'ar';

export const PROVIDER_IDS = ['anthropic', 'openai', 'gemini', 'ollama', 'mock'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export type QuestionType = 'mcq' | 'short' | 'numeric' | 'expression' | 'code';

export type Verdict = 'correct' | 'partial' | 'incorrect' | 'careless' | 'ambiguous';

/** Tutor actions the learner can trigger from the UI. */
export const ACTIONS = [
  'start',
  'answer',
  'message',
  'explain_differently',
  'another_example',
  'harder',
  'easier',
  'next',
  'quiz',
  'summary',
] as const;
export type TutorAction = (typeof ACTIONS)[number];

export interface PublicUser {
  id: string;
  email: string;
  displayName: string | null;
  role: 'learner' | 'admin';
  ageGroup: AgeGroup;
  uiLanguage: UiLanguage;
  teachingLanguage: string;
  teachingStyle: TeachingStyle;
  sessionMinutes: number;
  onboarded: boolean;
  guardianEmail: string | null;
}

export interface Enrollment {
  id: string;
  subject: string;
  topic: string;
  level: Level;
  goals: string | null;
  diagnosticDone: boolean;
  createdAt: string;
  lastActiveAt: string;
  masteryBand?: MasteryBand;
}

/** A question as the client sees it: never includes the answer key. */
export interface PublicQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  difficulty: number;
  concept: string;
  hintsAvailable: number;
  hintsShown: string[];
  solution: string | null; // only populated once revealed
  status: 'open' | 'answered' | 'revealed';
}

export interface Evaluation {
  verdict: Verdict;
  score: number; // 0..1
  feedback: string;
  misconception: string | null;
  checkedBy: 'rule' | 'ai' | 'rule+ai';
}

export interface ChatMessage {
  id: string;
  role: 'tutor' | 'learner' | 'system';
  content: string;
  createdAt: string;
  question?: PublicQuestion | null;
  evaluation?: Evaluation | null;
  sources?: SourceRef[];
}

export interface SourceRef {
  documentId: string;
  filename: string;
  chunkIndex: number;
}

export interface LessonPlanConcept {
  name: string;
  status: 'pending' | 'current' | 'done';
}

export interface SessionView {
  id: string;
  enrollmentId: string;
  subject: string;
  topic: string;
  mode: Mode;
  level: Level;
  phase: Phase;
  provider: ProviderId;
  model: string;
  plan: LessonPlanConcept[];
  currentConcept: string | null;
  workingDifficulty: number;
  messages: ChatMessage[];
  notices: AdaptNotice[];
  startedAt: string;
  endedAt: string | null;
}

/** An explainable change made by the adaptive engine. */
export interface AdaptNotice {
  kind: 'difficulty_up' | 'difficulty_down' | 'level_suggestion' | 'review_suggestion' | 'prerequisite_block';
  reason: string;
  suggestedLevel?: Level;
  createdAt: string;
}

export type MasteryBand = 'not_started' | 'emerging' | 'developing' | 'secure' | 'strong';

export interface ConceptProgress {
  subject: string;
  topic: string;
  concept: string;
  band: MasteryBand;
  estimate: number; // rough model estimate, shown as a band
  attempts: number;
  correct: number;
  hintsUsed: number;
  lastSeen: string;
}

export interface ProgressSummary {
  totals: { attempts: number; correct: number; partial: number; hintsUsed: number; minutes: number };
  accuracyByDay: { day: string; attempts: number; accuracy: number }[];
  concepts: ConceptProgress[];
  misconceptions: { subject: string; concept: string; description: string; count: number }[];
  recommendations: Recommendation[];
  dueFlashcards: number;
}

export interface Recommendation {
  kind: 'review' | 'continue' | 'level_up' | 'revise_flashcards' | 'start';
  enrollmentId?: string;
  subject?: string;
  topic?: string;
  concept?: string;
  reason: string;
}

export interface Flashcard {
  id: string;
  subject: string;
  topic: string;
  front: string;
  back: string;
  dueAt: string;
  intervalDays: number;
  repetitions: number;
}

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  enabled: boolean;
  configured: boolean;
  defaultModel: string;
  models: string[];
  notes: string;
}

export interface ExamView {
  id: string;
  subject: string;
  topic: string;
  level: Level;
  durationSec: number;
  startedAt: string;
  submittedAt: string | null;
  questions: PublicQuestion[];
  report: ExamReport | null;
}

export interface ExamReport {
  score: number;
  maxScore: number;
  percent: number;
  timeTakenSec: number;
  perQuestion: { questionId: string; verdict: Verdict; score: number; feedback: string; solution: string }[];
  strengths: string[];
  weaknesses: string[];
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    retryable?: boolean;
    retryAfterMs?: number;
  };
}

export const SUBJECTS = [
  'mathematics',
  'physics',
  'chemistry',
  'biology',
  'english',
  'arabic',
  'languages',
  'computer_science',
  'engineering',
  'business',
  'economics',
  'general_knowledge',
  'custom',
] as const;
