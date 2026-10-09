// Database row types. Portable across SQLite and PostgreSQL:
// - ids are text UUIDs
// - timestamps are ISO-8601 text
// - booleans are integers (0/1)
// - structured values are JSON text

export interface UsersTable {
  id: string;
  email: string;
  password_hash: string;
  display_name: string | null;
  role: 'learner' | 'admin';
  age_group: string;
  guardian_email: string | null;
  ui_language: string;
  teaching_language: string;
  teaching_style: string;
  session_minutes: number;
  onboarded: number;
  allow_ai_history: number;
  created_at: string;
}

export interface EnrollmentsTable {
  id: string;
  user_id: string;
  subject: string;
  topic: string;
  level: string;
  goals: string | null;
  diagnostic_done: number;
  created_at: string;
  last_active_at: string;
}

export interface TutorSessionsTable {
  id: string;
  user_id: string;
  enrollment_id: string;
  mode: string;
  level: string;
  phase: string;
  provider: string;
  model: string;
  state_json: string;
  started_at: string;
  ended_at: string | null;
  active_seconds: number;
}

export interface MessagesTable {
  id: string;
  session_id: string;
  user_id: string;
  role: 'tutor' | 'learner' | 'system';
  content: string;
  question_id: string | null;
  meta_json: string | null;
  created_at: string;
}

export interface QuestionsTable {
  id: string;
  user_id: string;
  session_id: string | null;
  exam_id: string | null;
  subject: string;
  topic: string;
  concept: string;
  type: string;
  prompt: string;
  options_json: string | null;
  // Server-only. Never sent to the client before the question is answered/revealed.
  answer_json: string;
  hints_json: string;
  solution: string;
  difficulty: number;
  hints_shown: number;
  status: 'open' | 'answered' | 'revealed';
  created_at: string;
}

export interface AttemptsTable {
  id: string;
  question_id: string;
  user_id: string;
  answer: string;
  verdict: string;
  score: number;
  hints_used: number;
  time_ms: number | null;
  confidence: number | null;
  feedback: string;
  misconception: string | null;
  checked_by: string;
  created_at: string;
}

export interface MasteryTable {
  id: string;
  user_id: string;
  subject: string;
  topic: string;
  concept: string;
  estimate: number;
  attempts: number;
  correct: number;
  partial: number;
  hints_used: number;
  streak: number;
  last_seen: string;
}

export interface MisconceptionsTable {
  id: string;
  user_id: string;
  subject: string;
  concept: string;
  description: string;
  count: number;
  last_seen: string;
}

export interface FlashcardsTable {
  id: string;
  user_id: string;
  subject: string;
  topic: string;
  front: string;
  back: string;
  ease: number;
  interval_days: number;
  repetitions: number;
  due_at: string;
  created_at: string;
}

export interface BookmarksTable {
  id: string;
  user_id: string;
  kind: 'message' | 'session' | 'question';
  ref_id: string;
  title: string;
  note: string | null;
  created_at: string;
}

export interface ExamsTable {
  id: string;
  user_id: string;
  enrollment_id: string;
  subject: string;
  topic: string;
  level: string;
  duration_sec: number;
  started_at: string;
  submitted_at: string | null;
  report_json: string | null;
}

export interface DocumentsTable {
  id: string;
  user_id: string;
  filename: string;
  mime: string;
  size: number;
  subject: string | null;
  created_at: string;
}

export interface DocumentChunksTable {
  id: string;
  document_id: string;
  user_id: string;
  idx: number;
  text: string;
}

export interface ProviderSettingsTable {
  provider: string;
  enabled: number;
  default_model: string | null;
  models_json: string | null;
  updated_at: string;
}

export interface AdaptEventsTable {
  id: string;
  user_id: string;
  enrollment_id: string;
  session_id: string | null;
  kind: string;
  reason: string;
  from_value: string | null;
  to_value: string | null;
  created_at: string;
}

export interface DB {
  users: UsersTable;
  enrollments: EnrollmentsTable;
  tutor_sessions: TutorSessionsTable;
  messages: MessagesTable;
  questions: QuestionsTable;
  attempts: AttemptsTable;
  mastery: MasteryTable;
  misconceptions: MisconceptionsTable;
  flashcards: FlashcardsTable;
  bookmarks: BookmarksTable;
  exams: ExamsTable;
  documents: DocumentsTable;
  document_chunks: DocumentChunksTable;
  provider_settings: ProviderSettingsTable;
  adapt_events: AdaptEventsTable;
}
