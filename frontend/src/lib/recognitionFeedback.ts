import type { Lang } from "./types";

const KEY = "gv.recognition-feedback.v1";
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export interface RecognitionExample {
  id: string;
  language: Lang;
  heard: string;
  corrected: string;
  consent_confirmed: true;
  count: number;
  updated_at: number;
}

export function readRecognitionExamples(): RecognitionExample[] {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Local recognition feedback is malformed.");
  const now = Date.now();
  const kept = (parsed as RecognitionExample[]).filter((item) =>
    item && item.consent_confirmed === true && Number.isFinite(item.updated_at)
      && item.updated_at <= now && now - item.updated_at < RETENTION_MS
  );
  if (kept.length !== parsed.length) localStorage.setItem(KEY, JSON.stringify(kept));
  return kept;
}

export function recordRecognitionCorrection(language: Lang, heard: string, corrected: string): void {
  const original = heard.trim();
  const correction = corrected.trim();
  if (!original || !correction || original.toLowerCase() === correction.toLowerCase()) return;
  const examples = readRecognitionExamples();
  const match = examples.find((item) => item.language === language
    && item.heard.toLowerCase() === original.toLowerCase()
    && item.corrected.toLowerCase() === correction.toLowerCase());
  const now = Date.now();
  if (match) {
    match.count += 1;
    match.updated_at = now;
  } else {
    examples.push({
      id: crypto.randomUUID(), language, heard: original, corrected: correction,
      consent_confirmed: true, count: 1, updated_at: now,
    });
  }
  localStorage.setItem(KEY, JSON.stringify(examples.slice(-500)));
  window.dispatchEvent(new Event("gv-recognition-feedback-change"));
}

export function clearRecognitionExamples(): void {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event("gv-recognition-feedback-change"));
}

export function exportRecognitionExamples(): void {
  const blob = new Blob([JSON.stringify(readRecognitionExamples(), null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "meikanakku-recognition-corrections.json";
  link.click();
  URL.revokeObjectURL(link.href);
}
