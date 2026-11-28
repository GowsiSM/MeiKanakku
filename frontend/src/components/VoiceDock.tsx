import { useState } from "react";
import { Icon } from "./Icon";
import { Waveform } from "./ui";
import { useSettings } from "../lib/settings";
import { t } from "../lib/i18n";
import type { VoiceStatus } from "../lib/speech";

interface Props {
  status: VoiceStatus; busy: boolean; level: number; interim: string; error: string | null;
  label: string; onStart: () => void; onStop: () => void; onCancel: () => void; onType: (text: string) => void;
  onAudioFile: (file: File) => void;
}

/** Persistent mic control. Sticky at the bottom on mobile, inline on larger screens.
 *  A typed fallback and a visible stop/cancel are always available. */
export function VoiceDock({ status, busy, level, interim, error, label, onStart, onStop, onCancel, onType, onAudioFile }: Props) {
  const { ui } = useSettings();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const listening = status === "listening";
  const processing = busy || status === "processing";
  const msg = error === "mic-denied" ? t("micDenied", ui) : error === "no-speech-api" ? t("noSpeechApi", ui) : error;

  return (
    <section aria-label="Voice input"
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.25)] md:static md:z-auto md:rounded-card md:border md:px-6 md:py-5 md:shadow-none">
      <div className="mx-auto flex max-w-xl flex-col items-center gap-2">
        <Waveform level={level} active={listening} />
        <p className="min-h-[1.5rem] text-center text-base font-semibold text-forest" aria-hidden="true">
          {listening ? (interim || t("stListening", ui)) : processing ? t("stProcessing", ui) : label}
        </p>
        {msg && <p className="rounded-lg bg-amber-soft px-3 py-2 text-center text-sm" role="alert">{msg}</p>}

        <div className="flex w-full items-center justify-center gap-3">
          {listening && (
            <button className="btn-quiet" onClick={onCancel}><Icon n="cross" size={18} /> {t("cancel", ui)}</button>
          )}
          <button
            className={`relative grid h-20 w-20 shrink-0 place-items-center rounded-full text-white shadow-lg transition-colors disabled:opacity-50 ${listening ? "bg-error" : "bg-forest hover:bg-forest/90"}`}
            aria-label={listening ? t("stopListening", ui) : t("tapToSpeak", ui)} aria-pressed={listening}
            disabled={processing} onClick={listening ? onStop : onStart}>
            {listening && <span className="absolute inset-0 rounded-full bg-error animate-ring" aria-hidden="true" />}
            <span className="relative"><Icon n={listening ? "stop" : "mic"} size={32} /></span>
          </button>
          <button className="btn-quiet" aria-expanded={typing} onClick={() => setTyping((v) => !v)}>
            <Icon n="keyboard" size={18} /> <span className="hidden sm:inline">{t("typeInstead", ui)}</span>
          </button>
        </div>

        <label htmlFor="saved-audio" className={`btn-quiet ${processing ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
          Use saved audio (server transcription)
        </label>
        <input id="saved-audio" type="file" accept="audio/*,.webm,.wav,.ogg,.m4a,.mp4,.mp3" className="sr-only-live"
          disabled={processing} onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) onAudioFile(file);
            event.currentTarget.value = "";
          }} />
        <p className="max-w-xl text-center text-xs text-muted">
          The selected audio is sent to the server for transcription and is not retained. Internet and server ASR are required.
        </p>

        {typing && (
          <form className="flex w-full gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onType(text.trim()); setText(""); } }}>
            <label className="sr-only-live" htmlFor="typed">{t("typeInstead", ui)}</label>
            <input id="typed" className="input" value={text} onChange={(e) => setText(e.target.value)} autoFocus
              placeholder="2x + 4 = 10 / subtract 4 from both sides" />
            <button className="btn-primary" type="submit" disabled={processing}>{t("send", ui)}</button>
          </form>
        )}
        <p className="hidden text-xs text-muted md:block">{t("shortcuts", ui)}</p>
      </div>
    </section>
  );
}
