export type Lang = "en" | "ta" | "ta-en" | "hi";
export type Phase = "awaiting_problem" | "awaiting_step" | "awaiting_confirmation" | "solved" | "submitted";
export type Verification = "verified" | "invalid" | "warning" | null;

export interface ParseInfo {
  kind: string; ok: boolean; notes: string[]; uncertain: { heard: string; assumed: string }[];
  unknown_tokens: string[]; confidence: number; needs_attention: boolean;
}
export interface Step {
  id: number; idx: number | null; kind: string; state: "pending" | "confirmed" | "superseded";
  source: string; raw_transcript: string | null; correction_transcript: string | null;
  confirmed_transcript: string | null; asr_engine: string | null; asr_confidence: number | null;
  language: string | null; expression_sym: string | null; expression_display: string | null;
  operation: { op: string; operand_display: string } | null; parse: ParseInfo | null;
  verification: Verification; error_category: string | null; hint: string | null;
  evidence: Record<string, unknown> | null; in_chain: boolean; replaces_id: number | null;
}
export interface SessionState {
  session: { id: string; student_name: string; language: Lang; status: string; created_at: string };
  phase: Phase; problem: Step | null; pending: Step | null; steps: Step[]; chain: Step[]; solved: boolean;
  say?: string; needs_attention?: boolean; unrecognised?: boolean; unclear_confirmation?: boolean;
  last_result?: { status: Verification; category: string | null };
}
export interface Problem {
  id: string; topic: string; title: string; expression: string; spoken: Record<string, string>;
}
export interface ReportRecord {
  id: number; step_number: number | null; kind: string; source: string;
  raw_asr_transcript: string | null; student_correction_transcript: string | null;
  confirmed_transcript: string | null; interpreted_expression: string | null;
  verification: Verification; state: string; error_category: string | null; hint: string | null;
  evidence: Record<string, unknown> | null; asr_engine: string | null; asr_confidence: number | null;
}
export interface Report {
  session: SessionState["session"]; problem: string | null; solved: boolean; final_answer: string | null;
  valid_steps: number; invalid_attempts: number; first_invalid_step: ReportRecord | null;
  error_categories: Record<string, number>; records: ReportRecord[]; note: string;
  integrity?: { algorithm: string; hash_chain: string[]; head: string; signature: string | null; signed: boolean };
}
export interface Submission {
  id: string; student_name: string; language: Lang; submitted_at: string; problem: string | null;
  solved: boolean; valid_steps: number; invalid_attempts: number; first_error_category: string | null;
  needs_review: boolean;
}
export interface Insights {
  total_submissions: number; solved: number; needs_review: number;
  error_patterns: { category: string; label: string; count: number }[];
  learning_gaps?: { category: string; count: number; summary: string }[];
  analytics?: { confirmed_step_records: number; correction_attempts: number; invalid_attempts: number };
}
export interface HistoryItem {
  id: string; language: Lang; status: string; created_at: string; problem: string | null;
  solved: boolean; valid_steps: number; invalid_attempts: number;
}
export interface FeedbackAudioResponse {
  translated_text: string;
  audio_base64: string | null;
  mime: string | null;
  cached?: boolean;
  reason?: string | null;
}
