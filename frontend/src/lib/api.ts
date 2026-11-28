import type { HistoryItem, Insights, IntegrityCheck, Lang, PracticeSet, Problem, Report, SessionState, Submission, WeeklyDigest } from "./types";

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
let teacherPin = "";
export const setTeacherPin = (p: string) => { teacherPin = p; };
const OUTBOX_KEY = "gv.mutation-outbox.v1";
export const OFFLINE_QUEUE_CHANGE = "gv-outbox-change";
export const OFFLINE_QUEUE_SYNCED = "gv-outbox-synced";
export const OFFLINE_QUEUE_ERROR = "gv-outbox-error";

interface QueuedMutation {
  id: string; path: string; body: unknown; sessionId: string; createdAt: number;
}

export class OfflineQueuedError extends Error {
  constructor() {
    super("Saved on this device. It will sync when the connection returns; this screen may not show the change until then.");
    this.name = "OfflineQueuedError";
  }
}

function readOutbox(): QueuedMutation[] {
  const raw = localStorage.getItem(OUTBOX_KEY);
  if (!raw) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error("The offline queue is malformed; queued changes were not sent.");
  return value as QueuedMutation[];
}

function emitOutbox(event: string, detail?: unknown) {
  window.dispatchEvent(new CustomEvent(event, { detail }));
}

function queueMutation(path: string, body: unknown): void {
  const queue = readOutbox();
  if (queue.length >= 100) throw new Error("The offline queue is full. Reconnect before recording more steps.");
  const match = path.match(/^\/api\/sessions\/([^/]+)\//);
  if (!match) throw new Error("This action cannot be queued offline.");
  queue.push({ id: crypto.randomUUID(), path, body, sessionId: match[1], createdAt: Date.now() });
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
  emitOutbox(OFFLINE_QUEUE_CHANGE, queue.length);
}

export function offlineQueueCount(): number {
  return readOutbox().length;
}

export function offlineQueueSessionCount(sessionId: string): number {
  return readOutbox().filter((item) => item.sessionId === sessionId).length;
}

export async function flushOfflineQueue(): Promise<void> {
  if (!navigator.onLine) return;
  const queue = readOutbox();
  while (queue.length) {
    const item = queue[0];
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (teacherPin) headers["X-Teacher-Pin"] = teacherPin;
    const response = await fetch(BASE + item.path, { method: "POST", headers, body: JSON.stringify(item.body) });
    if (!response.ok) {
      let detail = response.statusText;
      try { detail = (await response.json()).detail ?? detail; } catch { /* response may not be JSON */ }
      emitOutbox(OFFLINE_QUEUE_ERROR, `A saved step could not sync (${detail}). It remains queued.`);
      throw new Error(`Offline queue sync failed: ${detail}`);
    }
    await response.json();
    queue.shift();
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
    emitOutbox(OFFLINE_QUEUE_CHANGE, queue.length);
    emitOutbox(OFFLINE_QUEUE_SYNCED, item.sessionId);
  }
}

if (typeof window !== "undefined") {
  const sync = () => { void flushOfflineQueue().catch((error: unknown) => emitOutbox(OFFLINE_QUEUE_ERROR, String(error))); };
  window.addEventListener("online", sync);
  window.setTimeout(sync, 0);
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (!(init.body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (teacherPin) headers["X-Teacher-Pin"] = teacherPin;
  const res = await fetch(BASE + path, { ...init, headers });
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).detail ?? msg; } catch { /* ignore */ }
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return res.json() as Promise<T>;
}
const post = <T>(p: string, body?: unknown) => req<T>(p, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
const sessionMutation = async <T>(path: string, body?: unknown): Promise<T> => {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    queueMutation(path, body);
    throw new OfflineQueuedError();
  }
  return post<T>(path, body);
};

export const api = {
  problems: () => req<Problem[]>("/api/problems"),
  createSession: (student_name: string, language: Lang, problem_id?: string, problem_expression?: string) =>
    post<SessionState>("/api/sessions", {
      student_name, language, problem_id: problem_id ?? null, problem_expression: problem_expression ?? null,
    }),
  session: (id: string) => req<SessionState>(`/api/sessions/${id}`),
  utterance: (id: string, text: string, p: { language?: Lang; engine?: string; confidence?: number | null; source?: "speech" | "typed"; alternatives?: string[] } = {}) =>
    sessionMutation<SessionState>(`/api/sessions/${id}/utterance`, { text, ...p, confidence: p.confidence ?? null }),
  audio: (id: string, blob: Blob, language: Lang) => {
    const f = new FormData(); f.append("file", blob, "speech.webm"); f.append("language", language);
    return req<SessionState & { transcript: string }>(`/api/sessions/${id}/audio`, { method: "POST", body: f });
  },
  transcribe: (blob: Blob, language: Lang) => {
    const f = new FormData(); f.append("file", blob, "speech.webm"); f.append("language", language);
    return req<{ text: string; engine: string; confidence: number | null }>("/api/transcribe", { method: "POST", body: f });
  },
  confirm: (id: string, p: { decision?: "yes" | "no"; spoken?: string }) => sessionMutation<SessionState>(`/api/sessions/${id}/confirm`, p),
  undo: (id: string) => sessionMutation<SessionState>(`/api/sessions/${id}/undo`),
  submit: (id: string) => sessionMutation<SessionState>(`/api/sessions/${id}/submit`),
  report: (id: string) => req<Report>(`/api/sessions/${id}/report`),
  verifyReport: (id: string) => req<IntegrityCheck>(`/api/sessions/${id}/verify`),
  practice: (id: string) => req<PracticeSet>(`/api/sessions/${id}/practice`),
  reportHtmlUrl: (id: string) => `${BASE}/api/sessions/${id}/report.html`,
  reportCsvUrl: (id: string) => `${BASE}/api/sessions/${id}/report.csv`,
  history: (name: string) => req<HistoryItem[]>(`/api/students/${encodeURIComponent(name)}/sessions`),
  teacherSubmissions: () => req<Submission[]>("/api/teacher/submissions"),
  teacherDetail: (id: string) => req<Report>(`/api/teacher/submissions/${id}`),
  teacherInsights: () => req<Insights>("/api/teacher/insights"),
  teacherDigest: () => req<WeeklyDigest>("/api/teacher/digest"),
};
