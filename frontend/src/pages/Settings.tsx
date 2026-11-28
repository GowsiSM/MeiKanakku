import { useEffect, useState } from "react";
import { useSettings } from "../lib/settings";
import { LANG_LABEL, t } from "../lib/i18n";
import { browserAsrSupported } from "../lib/speech";
import type { Lang } from "../lib/types";
import { clearOfflineQueue, offlineQueueCount } from "../lib/api";
import {
  clearRecognitionExamples, exportRecognitionExamples, readRecognitionExamples,
  type RecognitionExample,
} from "../lib/recognitionFeedback";

export function SettingsPage() {
  const { s, set, ui } = useSettings();
  const [savedSteps, setSavedSteps] = useState(0);
  const [recognitionExamples, setRecognitionExamples] = useState<RecognitionExample[]>([]);
  const [feedbackError, setFeedbackError] = useState("");
  useEffect(() => {
    const update = () => setSavedSteps(offlineQueueCount());
    update();
    window.addEventListener("gv-outbox-change", update);
    return () => window.removeEventListener("gv-outbox-change", update);
  }, []);
  useEffect(() => {
    const update = () => {
      try { setRecognitionExamples(readRecognitionExamples()); setFeedbackError(""); }
      catch (error) { setFeedbackError((error as Error).message); }
    };
    update();
    window.addEventListener("gv-recognition-feedback-change", update);
    return () => window.removeEventListener("gv-recognition-feedback-change", update);
  }, []);
  return (
    <div className="mx-auto max-w-xl pt-4">
      <h1 className="text-2xl font-bold text-forest">{t("settingsTitle", ui)}</h1>
      <div className="card mt-6 grid gap-6 p-6">
        <div>
          <label htmlFor="sn" className="mb-1 block text-sm font-semibold">{t("yourName", ui)}</label>
          <input id="sn" className="input" value={s.studentName} onChange={(e) => set({ studentName: e.target.value })} />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t("language", ui)}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
              <label key={l} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-4 ${s.language === l ? "border-forest bg-sage" : "border-line"}`}>
                <input type="radio" name="lang" className="h-5 w-5 accent-[rgb(23,78,59)]" checked={s.language === l} onChange={() => set({ language: l })} />{LANG_LABEL[l]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("speakFeedback", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.speak} onChange={(e) => set({ speak: e.target.checked })} />
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("eyesClosed", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.eyesClosed} onChange={(e) => set({ eyesClosed: e.target.checked })} />
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("soundFeedback", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.soundFeedback} onChange={(e) => set({ soundFeedback: e.target.checked })} />
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("highContrast", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.contrast === "high"} onChange={(e) => set({ contrast: e.target.checked ? "high" : "normal" })} />
        </label>
        <section className="border-t border-line pt-4" aria-labelledby="recognition-feedback-title">
          <h2 id="recognition-feedback-title" className="font-semibold">Help improve recognition (optional)</h2>
          <p className="mt-1 text-sm text-muted">
            When you reject a read-back and give a correction, save that text pair on this device only. No audio is saved or uploaded.
            Entries expire after 30 days. Repeated pairs are suggestions for human review, not automatic parser changes.
          </p>
          <label className="mt-3 flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={s.recognitionFeedbackOptIn}
              onChange={(e) => set({ recognitionFeedbackOptIn: e.target.checked })} />
            <span>I consent to saving my rejected-reading corrections locally for this purpose.</span>
          </label>
          {s.recognitionFeedbackOptIn && <>
            <p className="mt-3 text-sm" role="status">{recognitionExamples.length} correction pair(s) recorded on this device</p>
            <ul className="mt-2 grid gap-2">
              {recognitionExamples.filter((item) => item.count >= 2).map((item) => (
                <li key={item.id} className="rounded-lg bg-sage/50 p-3 text-sm">
                  Candidate: “{item.heard}” → “{item.corrected}” ({item.count} corrections; {item.language})
                </li>
              ))}
            </ul>
            {feedbackError && <p role="alert" className="text-sm text-error">{feedbackError}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-quiet" disabled={!recognitionExamples.length} onClick={exportRecognitionExamples}>Export correction data</button>
              <button type="button" className="btn-quiet" disabled={!recognitionExamples.length} onClick={() => {
                if (window.confirm("Delete all locally saved recognition corrections?")) clearRecognitionExamples();
              }}>Clear corrections</button>
            </div>
          </>}
        </section>
        <div>
          <label htmlFor="ts" className="mb-1 block text-sm font-semibold">{t("textSize", ui)} ({Math.round(s.textScale * 100)}%)</label>
          <input id="ts" type="range" min="1" max="1.75" step="0.125" className="w-full accent-[rgb(23,78,59)]" value={s.textScale} onChange={(e) => set({ textScale: Number(e.target.value) })} />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t("asrMode", ui)}</legend>
          {(["browser", "server"] as const).map((m) => (
            <label key={m} className="flex min-h-[44px] items-center gap-3">
              <input type="radio" name="asr" className="h-5 w-5 accent-[rgb(23,78,59)]" checked={s.asrMode === m} onChange={() => set({ asrMode: m })} />
              {m === "browser" ? t("asrBrowser", ui) : t("asrServer", ui)}
            </label>
          ))}
          {!browserAsrSupported() && <p className="mt-2 rounded-lg bg-amber-soft px-3 py-2 text-sm">{t("noSpeechApi", ui)}</p>}
        </fieldset>
        <section className="border-t border-line pt-4" aria-labelledby="device-data-heading">
          <h2 id="device-data-heading" className="font-semibold">This device's saved data</h2>
          <p className="mt-1 text-sm text-muted">
            Offline steps may include transcript text. They expire after 7 days. Clear them before another person uses this device.
          </p>
          <button type="button" className="btn-quiet mt-3" disabled={!savedSteps} onClick={() => {
            if (window.confirm("Discard all saved offline transcripts? They will not be synced.")) clearOfflineQueue();
          }}>Clear saved offline steps ({savedSteps})</button>
        </section>
      </div>
    </div>
  );
}
