import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "./types";
import { SPEECH_LOCALE, TTS_LOCALE } from "./i18n";

/* ---------- Text to speech ---------- */
export function speak(text: string, lang: Lang, enabled = true): void {
  if (!enabled || !text || typeof speechSynthesis === "undefined") return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = TTS_LOCALE[lang];
    u.rate = 0.95;
    speechSynthesis.speak(u);
  } catch { /* TTS unavailable */ }
}
export const stopSpeaking = () => { try { speechSynthesis.cancel(); } catch { /* noop */ } };

export function playCue(kind: "listen" | "verified" | "retry"): void {
  if (typeof window === "undefined") return;
  const AudioContextCtor = window.AudioContext;
  if (!AudioContextCtor) return;
  try {
    const context = new AudioContextCtor();
    const notes = kind === "listen" ? [440] : kind === "verified" ? [523, 659] : [392, 330];
    let offset = 0;
    for (const frequency of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.13);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + offset);
      oscillator.stop(context.currentTime + offset + 0.14);
      offset += 0.12;
    }
    window.setTimeout(() => { void context.close(); }, offset * 1000 + 300);
  } catch { /* audio cues are optional */ }
}

/* ---------- Web Speech API (browser ASR) ---------- */
interface RecResult { transcript: string; confidence: number }
type SR = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<RecResult> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
};
const Ctor = (): (new () => SR) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
export const browserAsrSupported = () => typeof window !== "undefined" && !!Ctor();

export type VoiceStatus = "idle" | "listening" | "processing";
export interface Captured { text?: string; confidence?: number | null; alternatives?: string[]; blob?: Blob }

/** One recorder hook for both modes:
 *  - "browser": Web Speech API returns text + confidence.
 *  - "server": MediaRecorder returns an audio Blob for POST /audio (IndicConformer / Whisper).
 *  A live input level (0..1) from Web Audio drives the waveform in both modes. */
export function useVoice(lang: Lang, mode: "browser" | "server", onCapture: (c: Captured) => void) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const rec = useRef<SR | null>(null);
  const mr = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const ctx = useRef<AudioContext | null>(null);
  const cancelled = useRef(false);
  const cb = useRef(onCapture);
  cb.current = onCapture;

  const stopMeter = useCallback(() => {
    cancelAnimationFrame(raf.current); setLevel(0);
    ctx.current?.close().catch(() => undefined); ctx.current = null;
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
  }, []);

  const startMeter = useCallback((s: MediaStream, onLevel?: (value: number) => void) => {
    try {
      const ac = new AudioContext(); ctx.current = ac;
      const an = ac.createAnalyser(); an.fftSize = 256;
      ac.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const value = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        setLevel(value);
        onLevel?.(value);
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch { /* meter is decorative */ }
  }, []);

  const start = useCallback(async () => {
    setError(null); setInterim(""); cancelled.current = false;
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch { setError("mic-denied"); return; }
    if (mode === "server") {
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream.current);
      mr.current = r;
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        stopMeter();
        if (cancelled.current) { setStatus("idle"); return; }
        setStatus("processing");
        cb.current({ blob: new Blob(chunks, { type: r.mimeType || "audio/webm" }) });
      };
      const startedAt = Date.now();
      let heardSpeech = false;
      let quietSince = 0;
      startMeter(stream.current, (value) => {
        const now = Date.now();
        if (now - startedAt < 350) return;
        if (value >= 0.06) {
          heardSpeech = true;
          quietSince = 0;
        } else if (heardSpeech) {
          if (!quietSince) quietSince = now;
          else if (now - quietSince >= 1300 && r.state === "recording") r.stop();
        }
      });
      r.start(); setStatus("listening");
      return;
    }
    startMeter(stream.current);
    const C = Ctor();
    if (!C) { stopMeter(); setError("no-speech-api"); return; }
    const r = new C();
    r.lang = SPEECH_LOCALE[lang]; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
    let final = ""; let conf: number | null = null;
    let alternatives: string[] = [];
    r.onresult = (e) => {
      let tmp = "";
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i];
        const options = Array.from(result);
        const alt = options[0];
        if (result.isFinal) {
          final += alt.transcript + " ";
          conf = alt.confidence ?? null;
          alternatives = options.map((option) => option.transcript);
        } else tmp += alt.transcript;
      }
      setInterim((final + tmp).trim());
    };
    r.onerror = (e) => { if (e.error !== "aborted" && e.error !== "no-speech") setError(e.error); };
    r.onend = () => {
      stopMeter();
      const text = final.trim();
      if (cancelled.current || !text) { setStatus("idle"); return; }
      setStatus("processing"); cb.current({ text, confidence: conf, alternatives });
    };
    rec.current = r; r.start(); setStatus("listening");
  }, [lang, mode, startMeter, stopMeter]);

  const stop = useCallback(() => {
    if (mode === "server") mr.current?.state === "recording" && mr.current.stop();
    else rec.current?.stop();
  }, [mode]);

  const cancel = useCallback(() => {
    cancelled.current = true;
    if (mode === "server") mr.current?.state === "recording" ? mr.current.stop() : stopMeter();
    else { rec.current?.abort(); stopMeter(); }
    setStatus("idle"); setInterim("");
  }, [mode, stopMeter]);

  const done = useCallback(() => { setStatus("idle"); setInterim(""); }, []);
  useEffect(() => () => { cancelled.current = true; rec.current?.abort(); stopMeter(); }, [stopMeter]);

  return { status, interim, error, level, start, stop, cancel, done };
}
