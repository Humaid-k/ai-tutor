import type {
  Enrollment,
  ExamView,
  Flashcard,
  Level,
  Mode,
  ProgressSummary,
  ProviderId,
  ProviderInfo,
  PublicUser,
  SessionView,
  TutorAction,
} from '../../shared/src/types';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryable = false,
  ) {
    super(message);
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'same-origin',
    headers: {
      'x-requested-with': 'ai-tutor',
      ...(body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'error', e.message ?? res.statusText, Boolean(e.retryable));
  }
  return data as T;
}

export interface TurnResponse {
  session: SessionView;
  providerError?: { code: string; message: string; retryable: boolean };
}

export interface PublicProvider {
  id: ProviderId;
  label: string;
  defaultModel: string;
  models: string[];
  notes: string;
}

export const api = {
  me: () => call<{ user: PublicUser | null }>('GET', '/auth/me'),
  login: (email: string, password: string) => call<{ user: PublicUser }>('POST', '/auth/login', { email, password }),
  register: (b: { email: string; password: string; ageGroup: string; guardianEmail?: string; guardianConsent?: boolean; uiLanguage: string }) =>
    call<{ user: PublicUser }>('POST', '/auth/register', b),
  logout: () => call('POST', '/auth/logout'),
  updateProfile: (b: Partial<{ displayName: string | null; uiLanguage: string; teachingLanguage: string; teachingStyle: string; sessionMinutes: number; onboarded: boolean }>) =>
    call<{ user: PublicUser }>('PATCH', '/profile', b),

  catalog: () => call<{ samples: { subject: string; topic: string; level: Level; language: string; concepts: string[] }[] }>('GET', '/catalog'),
  providers: () => call<{ providers: PublicProvider[] }>('GET', '/providers'),

  enrollments: () => call<{ enrollments: Enrollment[] }>('GET', '/enrollments'),
  enroll: (b: { subject: string; topic: string; level: Level; goals?: string | null }) => call<{ enrollment: { id: string } }>('POST', '/enrollments', b),
  updateEnrollment: (id: string, b: { level?: Level; goals?: string | null }) => call('PATCH', `/enrollments/${id}`, b),
  deleteEnrollment: (id: string) => call('DELETE', `/enrollments/${id}`),

  sessions: () =>
    call<{ sessions: { id: string; mode: Mode; level: Level; provider: string; model: string; started_at: string; ended_at: string | null; active_seconds: number; subject: string; topic: string }[] }>(
      'GET',
      '/sessions',
    ),
  startSession: (b: { enrollmentId: string; mode: Mode; provider?: ProviderId | null; model?: string | null }) => call<TurnResponse>('POST', '/sessions', b),
  session: (id: string) => call<{ session: SessionView }>('GET', `/sessions/${id}`),
  act: (id: string, action: TutorAction, opts: { text?: string; force?: boolean } = {}) => call<TurnResponse>('POST', `/sessions/${id}/action`, { action, ...opts }),
  answer: (id: string, b: { questionId: string; answer: string; confidence?: number | null; timeMs?: number | null }) => call<TurnResponse>('POST', `/sessions/${id}/answer`, b),
  hint: (id: string, questionId: string) => call<TurnResponse>('POST', `/sessions/${id}/hint`, { questionId }),
  reveal: (id: string, questionId: string) => call<TurnResponse>('POST', `/sessions/${id}/reveal`, { questionId }),
  setLevel: (id: string, level: Level) => call<TurnResponse>('POST', `/sessions/${id}/level`, { level }),
  switchProvider: (id: string, provider: ProviderId, model?: string | null) => call<TurnResponse>('POST', `/sessions/${id}/provider`, { provider, model }),
  endSession: (id: string) => call('POST', `/sessions/${id}/end`),

  exams: () => call<{ exams: { id: string; subject: string; topic: string; level: Level; started_at: string; submitted_at: string | null; percent: number | null }[] }>('GET', '/exams'),
  createExam: (b: { enrollmentId: string; questionCount: number; durationMin: number; level?: Level; provider?: ProviderId | null }) => call<{ exam: ExamView }>('POST', '/exams', b),
  exam: (id: string) => call<{ exam: ExamView }>('GET', `/exams/${id}`),
  submitExam: (id: string, answers: Record<string, string>) => call<{ exam: ExamView }>('POST', `/exams/${id}/submit`, { answers }),

  flashcards: (due = false) => call<{ flashcards: Flashcard[] }>('GET', `/flashcards${due ? '?due=1' : ''}`),
  addFlashcard: (b: { subject: string; topic: string; front: string; back: string }) => call('POST', '/flashcards', b),
  reviewFlashcard: (id: string, quality: number) => call<{ dueAt: string; intervalDays: number }>('POST', `/flashcards/${id}/review`, { quality }),
  deleteFlashcard: (id: string) => call('DELETE', `/flashcards/${id}`),

  bookmarks: () =>
    call<{ bookmarks: { id: string; kind: string; refId: string; title: string; note: string | null; createdAt: string; content: string | null; sessionId: string | null }[] }>('GET', '/bookmarks'),
  bookmark: (b: { kind: 'message' | 'session' | 'question'; refId: string; title: string; note?: string | null }) => call('POST', '/bookmarks', b),
  deleteBookmark: (id: string) => call('DELETE', `/bookmarks/${id}`),

  progress: () => call<{ progress: ProgressSummary }>('GET', '/progress'),
  adaptEvents: () =>
    call<{ events: { id: string; kind: string; reason: string; from_value: string | null; to_value: string | null; created_at: string; subject: string; topic: string }[] }>('GET', '/adapt-events'),

  documents: () => call<{ documents: { id: string; filename: string; mime: string; size: number; subject: string | null; createdAt: string }[] }>('GET', '/documents'),
  upload: (file: File, subject: string | null) => {
    const f = new FormData();
    f.append('file', file);
    if (subject) f.append('subject', subject);
    return call<{ document: { id: string; filename: string; chunks: number } }>('POST', '/documents', f);
  },
  deleteDocument: (id: string) => call('DELETE', `/documents/${id}`),

  exportData: () => call<Record<string, unknown>>('GET', '/privacy/export'),
  deleteAccount: (password: string) => call('DELETE', '/account', { password }),

  admin: {
    providers: () => call<{ providers: ProviderInfo[] }>('GET', '/admin/providers'),
    updateProvider: (id: ProviderId, b: { enabled?: boolean; defaultModel?: string; models?: string[] }) => call<{ providers: ProviderInfo[] }>('PATCH', `/admin/providers/${id}`, b),
    test: (id: ProviderId) => call<{ ok: boolean; model?: string; latencyMs?: number; sample?: string; error?: string }>('POST', `/admin/providers/${id}/test`),
    discover: (id: ProviderId) => call<{ models: string[] }>('POST', `/admin/providers/${id}/discover`),
    users: () => call<{ users: { id: string; email: string; role: string; age_group: string; guardian_email: string | null; created_at: string }[] }>('GET', '/admin/users'),
    setRole: (id: string, role: 'learner' | 'admin') => call('PATCH', `/admin/users/${id}`, { role }),
    deleteUser: (id: string) => call('DELETE', `/admin/users/${id}`),
    stats: () => call<{ users: number; sessions: number; attempts: number; documents: number }>('GET', '/admin/stats'),
  },
};
