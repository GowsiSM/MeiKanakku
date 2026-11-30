import type { FeedbackAudioResponse, HistoryItem, Insights, Lang, Problem, Report, SessionState, Submission } from "./types";

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
let teacherPin = "";
export const setTeacherPin = (p: string) => { teacherPin = p; };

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

export const api = {
  problems: () => req<Problem[]>("/api/problems"),
  createSession: (student_name: string, language: Lang, problem_id?: string) =>
    post<SessionState>("/api/sessions", { student_name, language, problem_id: problem_id ?? null }),
  session: (id: string) => req<SessionState>(`/api/sessions/${id}`),
  utterance: (id: string, text: string, p: { language?: Lang; engine?: string; confidence?: number | null; source?: "speech" | "typed" } = {}) =>
    post<SessionState>(`/api/sessions/${id}/utterance`, { text, ...p, confidence: p.confidence ?? null }),
  audio: (id: string, blob: Blob, language: Lang) => {
    const f = new FormData(); f.append("file", blob, "speech.webm"); f.append("language", language);
    return req<SessionState & { transcript: string }>(`/api/sessions/${id}/audio`, { method: "POST", body: f });
  },
  transcribe: (blob: Blob, language: Lang) => {
    const f = new FormData(); f.append("file", blob, "speech.webm"); f.append("language", language);
    return req<{ text: string; engine: string; confidence: number | null }>("/api/transcribe", { method: "POST", body: f });
  },
  confirm: (id: string, p: { decision?: "yes" | "no"; spoken?: string }) => post<SessionState>(`/api/sessions/${id}/confirm`, p),
  feedbackAudio: (text: string, language: Lang) =>
    post<FeedbackAudioResponse>("/api/feedback-audio", { text, language }),
  undo: (id: string) => post<SessionState>(`/api/sessions/${id}/undo`),
  submit: (id: string) => post<SessionState>(`/api/sessions/${id}/submit`),
  report: (id: string) => req<Report>(`/api/sessions/${id}/report`),
  reportHtmlUrl: (id: string) => `${BASE}/api/sessions/${id}/report.html`,
  reportCsvUrl: (id: string) => `${BASE}/api/sessions/${id}/report.csv`,
  history: (name: string) => req<HistoryItem[]>(`/api/students/${encodeURIComponent(name)}/sessions`),
  teacherSubmissions: () => req<Submission[]>("/api/teacher/submissions"),
  teacherDetail: (id: string) => req<Report>(`/api/teacher/submissions/${id}`),
  teacherInsights: () => req<Insights>("/api/teacher/insights"),
};
