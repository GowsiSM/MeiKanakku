import { useEffect, useRef, useState } from "react";
import { LoadingState } from "../components/ui";
import { useSettings } from "../lib/settings";
import { api } from "../lib/api";
import type { DatasetPrompt } from "../lib/types";

const PROMPTS_PER_SPEAKER = 10;
const SPEAKER_ID_PATTERN = /^speaker-\d{2,4}$/;

export function DatasetRecorder() {
  const { s } = useSettings();
  const [prompts, setPrompts] = useState<DatasetPrompt[]>([]);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [speakerId, setSpeakerId] = useState("");
  const [condition, setCondition] = useState<"quiet" | "noisy">("quiet");
  const [consent, setConsent] = useState(false);
  const [index, setIndex] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    setIndex(0);
    setBlob(null);
    setEnabled(null);
    setPrompts([]);
    setError("");
    api.datasetStatus()
      .then(async (status) => {
        if (!status.enabled) {
          setEnabled(false);
          return;
        }
        const items = await api.datasetPrompts(s.language);
        setPrompts(items.sort(() => Math.random() - 0.5).slice(0, PROMPTS_PER_SPEAKER));
        setEnabled(true);
      })
      .catch((e: unknown) => setError((e as Error).message));
  }, [s.language]);

  useEffect(() => () => {
    recorder.current?.stop();
    stream.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const prompt = prompts[index];
  const validSpeakerId = SPEAKER_ID_PATTERN.test(speakerId.trim());
  const start = async () => {
    setError("");
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Audio recording is not supported in this browser. Use a recent browser over HTTPS.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks.current = [];
      const active = new MediaRecorder(stream.current);
      recorder.current = active;
      active.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      active.onstop = () => {
        setBlob(new Blob(chunks.current, { type: active.mimeType || "audio/webm" }));
        stream.current?.getTracks().forEach((track) => track.stop());
        stream.current = null;
        setRecording(false);
      };
      active.start();
      setRecording(true);
    } catch (e) {
      setError((e as Error).message || "Microphone access was not granted.");
    }
  };

  const stop = () => recorder.current?.state === "recording" && recorder.current.stop();
  const upload = async () => {
    if (!prompt || !blob || !consent || !speakerId.trim()) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api.uploadDatasetRecording(prompt, speakerId.trim(), condition, blob);
      setMessage(`Recording saved. It will be deleted after ${saved.retention_days} days.`);
      setBlob(null);
      setIndex((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (enabled === null && !error) return <LoadingState label="Checking dataset recording status" />;
  return (
    <div className="mx-auto max-w-2xl pt-4">
      <h1 className="text-2xl font-bold text-forest">Speech dataset recorder</h1>
      {enabled === false && <section className="card mt-5 p-5" role="status">
        <h2 className="font-semibold">Recording is off</h2>
        <p className="mt-1 text-sm text-muted">Dataset recording is disabled by default. A project administrator must explicitly set DATASET_RECORDING_ENABLED=true to enable audio collection.</p>
      </section>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-error-soft p-3 text-error">{error}</p>}
      {enabled === true && <>
        <p className="mt-2 text-sm text-muted">
          Record up to {PROMPTS_PER_SPEAKER} prompted sentences. Audio is uploaded to this app's server and automatically
          deleted after 30 days. This collection is for evaluation, not public release. The consent wording is a prototype notice, not a legal review; confirm applicable requirements before collecting audio.
        </p>
        {!error && index >= prompts.length ? (
          <section className="card mt-5 p-5"><h2 className="font-semibold">Recording set complete</h2>
            <p className="mt-1 text-sm text-muted">{prompts.length} prompts were recorded for this speaker.</p></section>
        ) : prompt && (
          <section className="card mt-5 grid gap-4 p-5">
            <p className="eyebrow">Prompt {index + 1} of {prompts.length}</p>
            <p className="text-xl font-semibold" lang={prompt.language === "ta" ? "ta" : prompt.language === "hi" ? "hi" : "en"}>{prompt.text}</p>
            <p className="text-sm text-muted">Expected expression: <span className="font-math text-base text-ink">{prompt.expected_expression}</span></p>
            <label className="grid gap-1 text-sm font-semibold">Pseudonymous speaker ID
              <input className="input" value={speakerId} onChange={(e) => setSpeakerId(e.target.value)}
                autoComplete="off" maxLength={12} pattern="speaker-[0-9]{2,4}" placeholder="e.g. speaker-07" />
            </label>
            {speakerId && !validSpeakerId && <p className="text-sm text-error">Use a code like speaker-07, not a name or contact detail.</p>}
            <label className="grid gap-1 text-sm font-semibold">Recording condition
              <select className="input" value={condition} onChange={(e) => setCondition(e.target.value as "quiet" | "noisy")}>
                <option value="quiet">Quiet room (participant-reported)</option><option value="noisy">Noisy room (participant-reported)</option>
              </select>
            </label>
            <label className="flex items-start gap-3 rounded-xl bg-sage/50 p-3 text-sm">
              <input className="mt-1 h-5 w-5 shrink-0" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>I confirm the participant (or, for a minor, their parent or legal guardian) has read this notice and explicitly agrees to upload this voice recording and its pseudonymous language/prompt labels for evaluation. The audio and linked metadata are stored on this server for up to 30 days. Do not enter real names or contact details.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {!recording
                ? <button className="btn-primary" disabled={!consent || !validSpeakerId || busy || !!blob} onClick={() => void start()}>Record prompt</button>
                : <button className="btn-quiet" onClick={stop}>Stop recording</button>}
              {blob && <button className="btn-primary" disabled={!consent || !validSpeakerId || busy} onClick={() => void upload()}>
                {busy ? "Uploading…" : "Upload recording"}
              </button>}
              {blob && <button className="btn-quiet" disabled={busy} onClick={() => setBlob(null)}>Discard and rerecord</button>}
            </div>
            {blob && <p role="status" className="text-sm text-muted">Recording ready ({Math.ceil(blob.size / 1024)} KB); it has not been uploaded yet.</p>}
            {message && <p role="status" className="text-sm text-verified">{message}</p>}
          </section>
        )}
      </>}
    </div>
  );
}
