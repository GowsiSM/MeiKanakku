export type Lang = "en" | "ta" | "ta-en" | "hi";
export type Phase = "awaiting_problem" | "awaiting_step" | "awaiting_confirmation" | "solved" | "submitted";
export type Verification = "verified" | "invalid" | "warning" | null;

export interface ParseInfo {
  kind: string; ok: boolean; notes: string[]; uncertain: { heard: string; assumed: string }[];
  unknown_tokens: string[]; confidence: number; needs_attention: boolean;
  token_details?: { heard: string; normalized: string; language: string; doubtful: boolean }[];
  digit_confirmation?: { choices: string[]; hypotheses?: string[] };
  asr_hypotheses?: string[]; selected_hypothesis?: string; selection_reason?: "valid_next_step";
}
export interface Step {
  id: number; idx: number | null; kind: string; state: "pending" | "confirmed" | "superseded";
  source: string; raw_transcript: string | null; correction_transcript: string | null;
  confirmed_transcript: string | null; asr_engine: string | null; asr_confidence: number | null;
  language: string | null; expression_sym: string | null; expression_display: string | null;
  operation: { op: string; operand_display: string } | null; parse: ParseInfo | null;
  verification: Verification; error_category: string | null; hint: string | null;
  evidence: Record<string, unknown> | null; in_chain: boolean; replaces_id: number | null;
  justification_transcript?: string | null;
}
export interface SessionState {
  session: { id: string; student_name: string; language: Lang; status: string; created_at: string };
  phase: Phase; problem: Step | null; pending: Step | null; steps: Step[]; chain: Step[]; solved: boolean;
  say?: string; needs_attention?: boolean; unrecognised?: boolean; unclear_confirmation?: boolean;
  last_result?: { status: Verification; category: string | null; evidence?: Record<string, unknown> };
  verification_token?: string;
}
export interface Problem {
  id: string; topic: string; title: string; expression: string; spoken: Record<string, string>;
}
export interface DatasetPrompt {
  id: string;
  language: Lang;
  text: string;
  expected_expression: string;
}
export interface ReportRecord {
  id: number; step_number: number | null; kind: string; source: string;
  raw_asr_transcript: string | null; student_correction_transcript: string | null;
  confirmed_transcript: string | null; interpreted_expression: string | null;
  verification: Verification; state: string; error_category: string | null; hint: string | null;
  evidence: Record<string, unknown> | null; asr_engine: string | null; asr_confidence: number | null;
  language?: Lang;
  asr_hypotheses?: string[]; selected_hypothesis?: string | null;
  digit_confirmation?: { choices: string[]; hypotheses?: string[] } | null;
}
export interface Report {
  session: SessionState["session"]; problem: string | null; solved: boolean; final_answer: string | null;
  valid_steps: number; invalid_attempts: number; first_invalid_step: ReportRecord | null;
  error_categories: Record<string, number>; records: ReportRecord[]; note: string;
  integrity?: {
    algorithm: string; hash_chain: string[]; head: string; sealed_head?: string | null;
    signature: string | null; signed: boolean; sealed?: boolean;
  };
}
export interface IntegrityCheck {
  verified: boolean; sealed: boolean; signed: boolean; signature_valid: boolean | null;
  head: string; sealed_head: string | null; message: string;
}
export interface PracticeSet {
  category: string; label: string;
  items: { problem: string; correct_step: string; final_answer: string; incorrect_example: string | null; verified: boolean }[];
}
export interface Submission {
  id: string; student_name: string; language: Lang; submitted_at: string; problem: string | null;
  solved: boolean; valid_steps: number; invalid_attempts: number; first_error_category: string | null;
  needs_review: boolean; consecutive_invalid_attempts?: number;
}
export interface Insights {
  total_submissions: number; solved: number; needs_review: number;
  error_patterns: { category: string; label: string; count: number }[];
  learning_gaps?: { category: string; count: number; summary: string }[];
  analytics?: { confirmed_step_records: number; correction_attempts: number; invalid_attempts: number };
}
export interface WeeklyDigest {
  period_days: number; submission_count: number; student_count: number; generated_at: string;
  error_patterns: { category: string; label: string; count: number }[];
}
export interface TeacherComment {
  id: number;
  step_id: number;
  comment_text: string;
  created_at: string;
}
export interface HistoryItem {
  id: string; language: Lang; status: string; created_at: string; problem: string | null;
  solved: boolean; valid_steps: number; invalid_attempts: number;
}
