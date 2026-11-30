import { useCallback, useEffect, useRef, useState } from "react";
import { Equation, StatusBadge, spokenForReader } from "../components/ui";
import { VoiceDock } from "../components/VoiceDock";
import { Icon } from "../components/Icon";
import { useAnnounce } from "../components/Announcer";
import { go } from "../components/Shell";
import { api } from "../lib/api";
import { useSettings } from "../lib/settings";
import { t } from "../lib/i18n";
import { speak, stopSpeaking, useVoice, type Captured } from "../lib/speech";
import type { Lang, Problem, SessionState, Step } from "../lib/types";

interface FeedbackBanner {
  kind: "ok" | "bad" | "warn";
  text: string;
  expr?: string;
  translatedText?: string;
  translatedLang?: Lang;
  audioSrc?: string;
  autoplayBlocked?: boolean;
}

/* ---------- problem picker (step before a session exists) ---------- */
function Picker() {
  const { s, ui } = useSettings();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [err, setErr] = useState("");
  useEffect(() => { api.problems().then(setProblems).catch((e) => setErr(String(e.message))); }, []);
  const start = async (id?: string) => {
    try { const st = await api.createSession(s.studentName || "Student", s.language, id); go(`/solve/${st.session.id}`); }
    catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="mx-auto max-w-3xl pt-4">
      <h1 className="text-2xl font-bold text-forest">{t("chooseProblem", ui)}</h1>
      {err && <p role="alert" className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-error">{err}</p>}
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {problems.map((p) => (
          <li key={p.id}>
            <button className="card h-full w-full p-5 text-left hover:bg-sage/50" onClick={() => start(p.id)}>
              <span className="eyebrow">{p.topic} · {p.title}</span>
              <span className="eq mt-1 block !text-3xl">{p.expression}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="btn-quiet mt-4 w-full" onClick={() => start()}><Icon n="mic" /> {t("speakNewProblem", ui)}</button>
    </div>
  );
}

/* ---------- confirmation moment (Voice Journey) ---------- */
function ConfirmCard({ p, onYes, onNo, busy }: { p: Step; onYes: () => void; onNo: () => void; busy: boolean }) {
  const { ui } = useSettings();
  const parse = p.parse;
  const warn = parse?.needs_attention;
  return (
    <section className="card animate-settle p-5 md:p-7" aria-labelledby="confirm-h">
      <h2 id="confirm-h" className="sr-only-live">{t("stConfirm", ui)}</h2>
      <p className="eyebrow">{t("youSaid", ui)}</p>
      <p className="mt-1 text-lg leading-snug" lang={undefined}>“{p.correction_transcript ?? p.raw_transcript}”</p>
      <hr className="my-5 border-line" />
      <p className="eyebrow">{t("iUnderstood", ui)}</p>
      <Equation className="mt-1" label={spokenForReader(p.expression_display ?? "")}>{p.expression_display}</Equation>
      {warn && (
        <p className="mt-4 flex gap-2 rounded-lg bg-amber-soft px-3 py-2 text-sm" role="note">
          <Icon n="alert" size={18} /> <span>{t("checkWords", ui)}
            {parse && parse.uncertain.length > 0 && ` (${parse.uncertain.map((u) => `${u.heard}→${u.assumed}`).join(", ")})`}
            {parse && parse.notes.includes("assumed_both_sides") && " I assumed this applies to both sides."}
          </span>
        </p>
      )}
      <p className="mt-5 font-semibold">{t("isThisRight", ui)}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <button className="btn-primary" disabled={busy} onClick={onYes}><Icon n="check" /> {t("yesCorrect", ui)} <kbd className="ml-1 hidden rounded bg-white/20 px-1.5 text-xs md:inline">Y</kbd></button>
        <button className="btn-quiet" disabled={busy} onClick={onNo}><Icon n="cross" /> {t("correctIt", ui)} <kbd className="ml-1 hidden rounded bg-sage px-1.5 text-xs md:inline">N</kbd></button>
      </div>
    </section>
  );
}

function Timeline({ chain, ui }: { chain: Step[]; ui: ReturnType<typeof useSettings>["ui"] }) {
  return (
    <ol className="grid gap-2" aria-label={t("timeline", ui)}>
      {chain.map((c, i) => (
        <li key={c.id} className="rounded-xl border border-line bg-paper p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow">{i === 0 ? t("original", ui) : `Step ${i}`}</span>
            <StatusBadge v={c.verification} ui={ui} />
          </div>
          <Equation className="!text-2xl" label={spokenForReader(c.expression_display ?? "")}>{c.expression_display}</Equation>
          {i > 0 && <p className="mt-0.5 truncate text-xs text-muted">“{c.correction_transcript ?? c.raw_transcript}”</p>}
        </li>
      ))}
    </ol>
  );
}

/* ---------- active solving workspace: one screen, many states ---------- */
function Workspace({ id }: { id: string }) {
  const { s, ui } = useSettings();
  const announce = useAnnounce();
  const [st, setSt] = useState<SessionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fb, setFb] = useState<FeedbackBanner | null>(null);
  const stRef = useRef<SessionState | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioReqRef = useRef(0);
  stRef.current = st;

  const stopAudio = useCallback(() => {
    stopSpeaking();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, []);

  const apply = useCallback((n: SessionState, opts: { quiet?: boolean } = {}) => {
    const reqId = ++audioReqRef.current;
    stopAudio();
    setSt(n);
    const lr = n.last_result;
    if (lr) {
      const last = n.steps[n.steps.length - 1];
      const base: FeedbackBanner = lr.status === "verified"
        ? { kind: "ok", text: n.say ?? "" }
        : { kind: lr.status === "invalid" ? "bad" : "warn", text: n.say ?? "", expr: last?.expression_display ?? undefined };
      setFb(base);
      if (n.say) announce(n.say, lr.status === "invalid");
      if (!opts.quiet && n.say && s.speak) {
        const targetLang: Lang = s.feedbackLanguage === "auto" ? n.session.language : s.feedbackLanguage;
        api.feedbackAudio(n.say, targetLang).then((res) => {
          if (audioReqRef.current !== reqId) return;
          const audioSrc = res.audio_base64 ? `data:${res.mime || "audio/wav"};base64,${res.audio_base64}` : undefined;
          setFb((prev) => prev ? {
            ...prev,
            translatedText: res.translated_text || undefined,
            translatedLang: targetLang,
            audioSrc,
            autoplayBlocked: false,
          } : prev);
          if (res.translated_text && res.translated_text !== n.say) {
            announce(res.translated_text, lr.status === "invalid");
          }
          if (!audioSrc) {
            speak(res.translated_text || n.say || "", targetLang, s.speak);
          }
        }).catch(() => {
          if (audioReqRef.current !== reqId) return;
          speak(n.say || "", targetLang, s.speak);
        });
      }
    } else {
      if (n.say) {
        announce(n.say, false);
        if (!opts.quiet) speak(n.say, n.session.language, s.speak);
      }
      if (n.unrecognised || n.unclear_confirmation) setFb({ kind: "warn", text: n.say ?? "" });
      else setFb(null);
    }
  }, [announce, s.feedbackLanguage, s.speak, stopAudio]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !fb?.audioSrc) return;
    el.currentTime = 0;
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        setFb((prev) => (prev && prev.audioSrc === fb.audioSrc ? { ...prev, autoplayBlocked: true } : prev));
      });
    }
  }, [fb?.audioSrc]);

  useEffect(() => {
    api.session(id).then((n) => {
      setSt(n);
      const say = n.phase === "awaiting_confirmation" ? n.pending?.expression_display : n.chain.at(-1)?.expression_display;
      if (say) announce(`${t("problem", ui)}: ${spokenForReader(say)}`);
    }).catch((e) => setErr(e.message));
    return () => stopAudio();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const run = useCallback(async (fn: () => Promise<SessionState>) => {
    setBusy(true); setErr("");
    try { apply(await fn()); } catch (e) { setErr((e as Error).message); announce((e as Error).message, true); }
    finally { setBusy(false); }
  }, [apply, announce]);

  const handleText = useCallback((text: string, conf?: number | null, source: "speech" | "typed" = "speech") => {
    const command = text.toLowerCase().trim();
    if (["go to my work", "open my work", "என் பணிக்கு போ", "मेरा काम खोलो"].includes(command)) {
      go("/work");
      return Promise.resolve();
    }
    if (["open settings", "go to settings", "அமைப்புகள்", "सेटिंग्स खोलो"].includes(command)) {
      go("/settings");
      return Promise.resolve();
    }
    if (["open report", "read my report", "அறிக்கை", "रिपोर्ट खोलो"].includes(command)) {
      go(`/report/${id}`);
      return Promise.resolve();
    }
    const cur = stRef.current;
    if (!cur) return;
    stopAudio();
    if (cur.phase === "awaiting_confirmation") return run(() => api.confirm(id, { spoken: text }));
    return run(() => api.utterance(id, text, { language: cur.session.language, engine: source === "typed" ? "typed" : s.asrMode === "server" ? "server" : "browser", confidence: conf, source }));
  }, [id, run, s.asrMode, stopAudio]);

  const voice = useVoice(st?.session.language ?? s.language, s.asrMode, async (c: Captured) => {
    try {
      if (c.blob) {
        const r = await api.transcribe(c.blob, st?.session.language ?? s.language);
        await handleText(r.text, r.confidence);
      } else if (c.text) await handleText(c.text, c.confidence);
    } catch (e) { setErr((e as Error).message); }
    finally { voice.done(); }
  });

  // keyboard: Space mic, Y/N confirm, Esc cancel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || e.metaKey || e.ctrlKey) return;
      const cur = stRef.current; if (!cur) return;
      if (e.key === "Escape") { voice.cancel(); stopAudio(); }
      else if (e.key === " " && el.tagName !== "BUTTON") { e.preventDefault(); voice.status === "listening" ? voice.stop() : !busy && voice.start(); }
      else if (cur.phase === "awaiting_confirmation" && !busy) {
        if (e.key.toLowerCase() === "y") run(() => api.confirm(id, { decision: "yes" }));
        if (e.key.toLowerCase() === "n") run(() => api.confirm(id, { decision: "no" }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, id, run, stopAudio, voice]);

  if (err && !st) return <p role="alert" className="mt-8 rounded-lg bg-error-soft p-4 text-error">{err}</p>;
  if (!st) return <p className="mt-8 text-muted" role="status">…</p>;

  const cur = st.chain.at(-1);
  const phaseLabel = st.phase === "awaiting_confirmation" ? t("stConfirm", ui) : st.phase === "solved" ? t("stSolved", ui) : t("stIdle", ui);
  const dockLabel = st.phase === "awaiting_confirmation" ? t("stConfirm", ui) + " — " + t("tapToSpeak", ui)
    : st.phase === "awaiting_problem" ? t("speakNewProblem", ui) : st.phase === "solved" ? t("stSolved", ui) : t("speakNext", ui);
  const example = st.phase === "awaiting_problem" ? "Two x plus four equals ten" : "Subtract four from both sides";
  const submitted = st.phase === "submitted";
  const showTranslated = !!(fb?.translatedText && fb.translatedText !== fb.text);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_var(--panel,320px)] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="mx-auto w-full max-w-2xl pt-4 lg:max-w-none">
        <p className="eyebrow">{st.session.student_name} · {phaseLabel}</p>

        {/* current equation: the stage */}
        <div className="mt-2">
          {cur ? (
            <>
              <p className="eyebrow">{st.chain.length === 1 ? t("problem", ui) : `Step ${st.chain.length - 1}`}</p>
              <Equation label={spokenForReader(cur.expression_display ?? "")} className="mt-1">{cur.expression_display}</Equation>
            </>
          ) : (
            <h1 className="text-2xl font-bold text-forest md:text-3xl">{t("speakNewProblem", ui)}</h1>
          )}
        </div>

        {/* feedback: gentle, never a red screen */}
        {fb && (
          <div role="status" className={`mt-5 animate-settle rounded-card border p-4 ${fb.kind === "ok" ? "border-verified/40 bg-verified-soft" : fb.kind === "bad" ? "border-error/40 bg-error-soft" : "border-amber/40 bg-amber-soft"}`}>
            <p className="flex items-center gap-2 font-semibold">
              <Icon n={fb.kind === "ok" ? "check" : "alert"} size={20} />
              {fb.kind === "ok" ? t("verified", ui) : fb.kind === "bad" ? t("stError", ui) : t("warning", ui)}
            </p>
            {fb.expr && fb.kind !== "ok" && <Equation className="mt-1 !text-2xl">{fb.expr}</Equation>}
            <p className="mt-1">{fb.text}</p>
            {(showTranslated || fb.audioSrc) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-3" aria-live="polite">
                {showTranslated && (
                  <p className="flex items-start gap-2 text-base font-medium"
                    lang={fb.translatedLang === "ta-en" ? "ta" : fb.translatedLang}>
                    <Icon n="speaker" size={18} className="mt-1 shrink-0 text-forest" />
                    <span>{fb.translatedText}</span>
                  </p>
                )}
                {fb.audioSrc && (
                  <div className="flex items-center gap-2">
                    <button type="button" className="btn-quiet min-h-[44px] px-3 py-1.5 text-sm"
                      onClick={() => {
                        const el = audioRef.current;
                        if (!el) return;
                        el.currentTime = 0;
                        el.play().catch(() => undefined);
                        setFb((prev) => (prev ? { ...prev, autoplayBlocked: false } : prev));
                      }}>
                      <Icon n="speaker" size={18} /> {t("playExplanation", ui)}
                    </button>
                    <audio ref={audioRef} src={fb.audioSrc} aria-label={t("playExplanation", ui)} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {err && <p role="alert" className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-error">{err}</p>}

        <div className="mt-6">
          {st.phase === "awaiting_confirmation" && st.pending ? (
            <ConfirmCard p={st.pending} busy={busy}
              onYes={() => run(() => api.confirm(id, { decision: "yes" }))} onNo={() => run(() => api.confirm(id, { decision: "no" }))} />
          ) : st.phase === "solved" ? (
            <section className="card animate-settle p-6 text-center">
              <p className="eyebrow">{t("stSolved", ui)}</p>
              <Equation className="my-2" label={spokenForReader(cur?.expression_display ?? "")}>{cur?.expression_display}</Equation>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button className="btn-primary" onClick={() => run(() => api.submit(id))}>{t("finish", ui)}</button>
                <button className="btn-quiet" disabled={busy} onClick={() => run(() => api.undo(id))}><Icon n="undo" size={18} /> {t("undo", ui)}</button>
              </div>
            </section>
          ) : submitted ? (
            <section className="card p-6 text-center">
              <a className="btn-primary" href={`#/report/${id}`}>{t("viewReport", ui)}</a>
            </section>
          ) : (
            <section className="card p-5 md:p-7">
              <p className="text-lg font-semibold">{st.phase === "awaiting_problem" ? t("speakNewProblem", ui) : t("speakNext", ui)}</p>
              <p className="mt-1 text-muted">{t("tryExample", ui)}: “{example}”</p>
              {st.chain.length > 1 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className="btn-quiet" disabled={busy} onClick={() => run(() => api.undo(id))}><Icon n="undo" size={18} /> {t("undo", ui)}</button>
                  <button className="btn-quiet" disabled={busy} onClick={() => run(() => api.submit(id))}>{t("finish", ui)}</button>
                </div>
              )}
            </section>
          )}
        </div>

        {/* timeline on small screens: expandable */}
        {st.chain.length > 0 && (
          <details className="card mt-6 p-4 lg:hidden">
            <summary className="flex min-h-[44px] cursor-pointer items-center justify-between font-semibold">
              {t("timeline", ui)} <span className="text-sm text-muted">{st.chain.length}</span>
            </summary>
            <div className="mt-3"><Timeline chain={st.chain} ui={ui} /></div>
          </details>
        )}

        {!submitted && st.phase !== "solved" && (
          <div className="mt-6">
            <VoiceDock status={voice.status} busy={busy} level={voice.level} interim={voice.interim} error={voice.error}
              label={dockLabel} onStart={voice.start} onStop={voice.stop} onCancel={voice.cancel}
              onType={(x) => handleText(x, null, "typed")} />
          </div>
        )}
      </div>

      {/* desktop right panel */}
      <aside className="hidden lg:block" aria-label={t("timeline", ui)}>
        <div className="card sticky top-6 p-5">
          <h2 className="eyebrow mb-3">{t("timeline", ui)}</h2>
          {st.chain.length ? <Timeline chain={st.chain} ui={ui} /> : <p className="text-sm text-muted">—</p>}
        </div>
      </aside>
    </div>
  );
}

export function Solve({ id }: { id?: string }) {
  return id ? <Workspace id={id} /> : <Picker />;
}
