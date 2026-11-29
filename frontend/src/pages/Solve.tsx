import { useCallback, useEffect, useRef, useState } from "react";
import { EmptyState, Equation, LoadingState, StatusBadge, spokenForReader } from "../components/ui";
import { VoiceDock } from "../components/VoiceDock";
import { EquationScale, TokenChips } from "../components/LearningVisuals";
import { Icon } from "../components/Icon";
import { useAnnounce } from "../components/Announcer";
import { go } from "../components/Shell";
import { api, offlineQueueSessionCount, OFFLINE_QUEUE_SYNCED, OfflineQueuedError } from "../lib/api";
import { useSettings } from "../lib/settings";
import { t } from "../lib/i18n";
import { playCue, speak, stopSpeaking, useVoice, type Captured } from "../lib/speech";
import { recordRecognitionCorrection } from "../lib/recognitionFeedback";
import type { Problem, SessionState, Step } from "../lib/types";

/* ---------- problem picker (step before a session exists) ---------- */
function Picker() {
  const { s, ui } = useSettings();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.problems().then(setProblems).catch((e) => setErr(String(e.message))).finally(() => setLoading(false)); }, []);
  const start = async (id?: string) => {
    try { const st = await api.createSession(s.studentName || "Student", s.language, id); go(`/solve/${st.session.id}`); }
    catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="mx-auto max-w-3xl pt-4">
      <h1 className="text-2xl font-bold text-forest">{t("chooseProblem", ui)}</h1>
      {err && <p role="alert" className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-error">{err}</p>}
      {loading && <LoadingState label="Loading practice problems" />}
      {!loading && !err && problems.length === 0 && <EmptyState title="No practice problems available" detail="Check your connection and try again." />}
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
function ConfirmCard({ p, onYes, onNo, onDigit, busy }: {
  p: Step; onYes: () => void; onNo: () => void; onDigit: (hypothesis: string) => void; busy: boolean;
}) {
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
      {parse?.selection_reason === "valid_next_step" && (
        <p className="mt-3 rounded-lg bg-verified-soft px-3 py-2 text-sm" role="note">
          I compared the speech alternatives with your previous equation and selected the reading that makes a valid next step. Please check that it matches what you said.
        </p>
      )}
      {warn && (
        <p className="mt-4 flex gap-2 rounded-lg bg-amber-soft px-3 py-2 text-sm" role="note">
          <Icon n="alert" size={18} /> <span>{t("checkWords", ui)}
            {parse && parse.uncertain.length > 0 && ` (${parse.uncertain.map((u) => `${u.heard}→${u.assumed}`).join(", ")})`}
            {parse && parse.notes.includes("assumed_both_sides") && " I assumed this applies to both sides."}
          </span>
        </p>
      )}
      {parse && parse.confidence < 0.8 && <p className="mt-3 rounded-lg bg-amber-soft px-3 py-2 text-sm" role="status">
        I may be unsure about some of these words. Please check the reading before continuing.
      </p>}
      {parse?.digit_confirmation?.choices && parse.digit_confirmation.hypotheses && <div className="mt-3 rounded-lg border border-amber bg-amber-soft p-3" role="group" aria-label="Clarify the recognized number">
        <p className="font-semibold" role="alert">Which number did you say: {parse.digit_confirmation.choices.join(" or ")}?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {parse.digit_confirmation.choices.map((choice, index) => <button key={choice} className="btn-quiet"
            disabled={busy} onClick={() => onDigit(parse.digit_confirmation?.hypotheses?.[index] ?? "")}>
            I meant {choice}
          </button>)}
        </div>
      </div>}
      <TokenChips parse={parse} />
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

function JustificationPrompt({ id, language }: { id: string; language: SessionState["session"]["language"] }) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const voiceRef = useRef<{ done: () => void } | null>(null);
  const voice = useVoice(language, "browser", (captured) => {
    if (captured.text) setText(captured.text);
    voiceRef.current?.done();
  });
  voiceRef.current = voice;
  const check = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const result = await api.justify(id, text.trim());
      setMessage(result.message);
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <details className="card mt-4 p-4">
      <summary className="min-h-[44px] cursor-pointer font-semibold">Optional: explain why this step keeps the equation balanced</summary>
      <div className="mt-3 grid gap-2">
        <label className="grid gap-1 text-sm font-semibold">Your explanation
          <textarea className="input min-h-20" maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="For example: the same operation must be applied to both sides." />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-quiet" onClick={() => voice.status === "listening" ? voice.stop() : void voice.start()}>
            {voice.status === "listening" ? "Stop speaking" : "Speak your reason"}
          </button>
          <button type="button" className="btn-primary" disabled={busy || !text.trim()} onClick={() => void check()}>Check explanation</button>
        </div>
        {voice.error && <p role="alert" className="text-sm text-error">Voice input error: {voice.error}</p>}
        {message && <p role="status" className="text-sm">{message}</p>}
      </div>
    </details>
  );
}

/* ---------- active solving workspace: one screen, many states ---------- */
function Workspace({ id }: { id: string }) {
  const { s, ui } = useSettings();
  const announce = useAnnounce();
  const [st, setSt] = useState<SessionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [queuedPending, setQueuedPending] = useState(false);
  const [err, setErr] = useState("");
  const [fb, setFb] = useState<{ kind: "ok" | "bad" | "warn"; text: string; expr?: string; category?: string | null } | null>(null);
  const [ladderText, setLadderText] = useState("");
  const [ladderBusy, setLadderBusy] = useState(false);
  const stRef = useRef<SessionState | null>(null);
  stRef.current = st;
  const rejectedReading = useRef<{ transcript: string; language: SessionState["session"]["language"] } | null>(null);

  const rememberRejected = useCallback((step: Step | null | undefined, language: SessionState["session"]["language"]) => {
    if (step?.raw_transcript) rejectedReading.current = { transcript: step.raw_transcript, language };
  }, []);

  const saveCorrection = useCallback((corrected: string) => {
    const rejected = rejectedReading.current;
    rejectedReading.current = null;
    if (rejected && s.recognitionFeedbackOptIn) {
      recordRecognitionCorrection(rejected.language, rejected.transcript, corrected);
    }
  }, [s.recognitionFeedbackOptIn]);

  const apply = useCallback((n: SessionState, opts: { quiet?: boolean } = {}) => {
    setSt(n);
    if (n.say) {
      announce(n.say, n.last_result?.status === "invalid");
      if (!opts.quiet) speak(n.say, n.session.language, s.speak || s.eyesClosed);
    }
    const lr = n.last_result;
    if (lr) {
      if (s.soundFeedback) playCue(lr.status === "verified" ? "verified" : "retry");
      const last = n.steps[n.steps.length - 1];
      setFb(lr.status === "verified" ? { kind: "ok", text: n.say ?? "" }
        : { kind: lr.status === "invalid" ? "bad" : "warn", text: n.say ?? "",
          expr: last?.expression_display ?? undefined, category: lr.category });
    } else if (n.unrecognised || n.unclear_confirmation) setFb({ kind: "warn", text: n.say ?? "" });
    else setFb(null);
  }, [announce, s.eyesClosed, s.speak, s.soundFeedback]);

  useEffect(() => {
    api.session(id).then((n) => {
      setSt(n);
      const say = n.phase === "awaiting_confirmation" ? n.pending?.expression_display : n.chain.at(-1)?.expression_display;
      if (say) announce(`${t("problem", ui)}: ${spokenForReader(say)}`);
    }).catch((e) => setErr(e.message));
    return () => stopSpeaking();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    try { setQueuedPending(offlineQueueSessionCount(id) > 0); }
    catch (error) { setErr((error as Error).message); }
    const synced = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) return;
      void api.session(id).then((next) => {
        setSt(next);
        setQueuedPending(offlineQueueSessionCount(id) > 0);
        const last = next.steps.at(-1);
        if (last?.verification) {
          setFb({
            kind: last.verification === "verified" ? "ok" : last.verification === "invalid" ? "bad" : "warn",
            text: last.hint ?? "Your saved step has synced.",
            expr: last.expression_display ?? undefined,
            category: last.error_category,
          });
        }
        const syncedMessage = "Your saved offline step has synced.";
        announce(syncedMessage, false);
        speak(syncedMessage, next.session.language, s.speak || s.eyesClosed);
      }).catch((error: unknown) => setErr((error as Error).message));
    };
    window.addEventListener(OFFLINE_QUEUE_SYNCED, synced);
    return () => window.removeEventListener(OFFLINE_QUEUE_SYNCED, synced);
  }, [announce, id, s.eyesClosed, s.speak]);

  const run = useCallback(async (fn: () => Promise<SessionState>) => {
    setBusy(true); setErr("");
    try { apply(await fn()); } catch (e) {
      if (e instanceof OfflineQueuedError) {
        setQueuedPending(true);
        setFb({ kind: "warn", text: e.message });
        announce(e.message, false);
      } else {
        setErr((e as Error).message);
        announce((e as Error).message, true);
      }
    }
    finally { setBusy(false); }
  }, [apply, announce]);

  const handleText = useCallback((text: string, conf?: number | null, source: "speech" | "typed" = "speech", alternatives?: string[], engine?: string) => {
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
    stopSpeaking();
    if (cur.phase === "awaiting_confirmation") {
      if (["no", "nope", "wrong", "illa", "illai", "இல்லை", "இல்ல", "nahi", "nahin", "नहीं", "galat", "गलत"]
        .some((word) => command === word || command.startsWith(`${word} `))) {
        rememberRejected(cur.pending, cur.session.language);
      }
      return run(() => api.confirm(id, { spoken: text }));
    }
    saveCorrection(text);
    return run(() => api.utterance(id, text, {
      language: cur.session.language,
      engine: source === "typed" ? "typed" : engine ?? (s.asrMode === "server" ? "server" : "browser"),
      confidence: conf, source, alternatives,
    }));
  }, [id, rememberRejected, run, saveCorrection, s.asrMode]);

  const handleAudioFile = useCallback(async (file: File) => {
    const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase();
    if (!extension || ![".webm", ".wav", ".ogg", ".m4a", ".mp4", ".mp3"].includes(extension)) {
      setErr("Choose a WebM, WAV, OGG, M4A, MP4, or MP3 audio file.");
      return;
    }
    if (!file.size || file.size > 15 * 1024 * 1024) {
      setErr("Choose an audio file smaller than 15 MiB.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const result = await api.transcribe(file, stRef.current?.session.language ?? s.language, file.name);
      await handleText(result.text, result.confidence, "speech", undefined, "server");
    } catch (error) {
      const message = (error as Error).message;
      setErr(message);
      announce(message, true);
    } finally {
      setBusy(false);
    }
  }, [announce, handleText, s.language]);

  const voice = useVoice(st?.session.language ?? s.language, s.asrMode, async (c: Captured) => {
    try {
      if (c.blob) {
        const r = await api.transcribe(c.blob, st?.session.language ?? s.language);
        await handleText(r.text, r.confidence);
      } else if (c.text) await handleText(c.text, c.confidence, "speech", c.alternatives);
    } catch (e) { setErr((e as Error).message); }
    finally { voice.done(); }
  });

  // keyboard: Space mic, Y/N confirm, Esc cancel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || e.metaKey || e.ctrlKey) return;
      const cur = stRef.current; if (!cur) return;
      if (e.key === "Escape") { voice.cancel(); stopSpeaking(); }
      else if (e.key === " " && el.tagName !== "BUTTON") { e.preventDefault(); voice.status === "listening" ? voice.stop() : !busy && voice.start(); }
      else if (cur.phase === "awaiting_confirmation" && !busy) {
        if (e.key.toLowerCase() === "y") run(() => api.confirm(id, { decision: "yes" }));
        if (e.key.toLowerCase() === "n") {
          rememberRejected(cur.pending, cur.session.language);
          run(() => api.confirm(id, { decision: "no" }));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, id, rememberRejected, run, voice]);

  if (err && !st) return <p role="alert" className="mt-8 rounded-lg bg-error-soft p-4 text-error">{err}</p>;
  if (!st) return <LoadingState label="Loading your solving session" />;

  const cur = st.chain.at(-1);
  const phaseLabel = st.phase === "awaiting_confirmation" ? t("stConfirm", ui) : st.phase === "solved" ? t("stSolved", ui) : t("stIdle", ui);
  const dockLabel = st.phase === "awaiting_confirmation" ? t("stConfirm", ui) + " — " + t("tapToSpeak", ui)
    : st.phase === "awaiting_problem" ? t("speakNewProblem", ui) : st.phase === "solved" ? t("stSolved", ui) : t("speakNext", ui);
  const example = st.phase === "awaiting_problem" ? "Two x plus four equals ten" : "Subtract four from both sides";
  const submitted = st.phase === "submitted";
  const speakHint = (text: string) => {
    setLadderText(text);
    speak(text, st.session.language, s.speak || s.eyesClosed);
  };
  const showWorkedFirstStep = async () => {
    setLadderBusy(true);
    try {
      const item = await api.hintExample(id);
      if (!item.verified) throw new Error("No verified example is available right now.");
      const text = `Similar problem ${item.problem}. A checked first balanced step is ${item.correct_step}.`;
      setLadderText(text);
      speak(text, st.session.language, s.speak || s.eyesClosed);
    } catch (e) {
      setErr((e as Error).message);
    } finally { setLadderBusy(false); }
  };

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
        {cur && st.chain.length > 1 && (
          <EquationScale
            expression={st.chain.at(-2)?.expression_display ?? cur.expression_display ?? ""}
            attempted={st.steps.at(-1)?.expression_display}
            verification={st.steps.at(-1)?.verification}
            operation={st.steps.at(-1)?.operation}
          />
        )}

        {/* feedback: gentle, never a red screen */}
        {fb && (
          <div role="status" className={`mt-5 animate-settle rounded-card border p-4 ${fb.kind === "ok" ? "border-verified/40 bg-verified-soft" : fb.kind === "bad" ? "border-error/40 bg-error-soft" : "border-amber/40 bg-amber-soft"}`}>
            <p className="flex items-center gap-2 font-semibold">
              <Icon n={fb.kind === "ok" ? "check" : "alert"} size={20} />
              {fb.kind === "ok" ? t("verified", ui) : fb.kind === "bad" ? t("stError", ui) : t("warning", ui)}
            </p>
            {fb.expr && fb.kind !== "ok" && <Equation className="mt-1 !text-2xl">{fb.expr}</Equation>}
            <p className="mt-1">{fb.text}</p>
            {fb.kind === "bad" && <div className="mt-3 flex flex-wrap gap-2" aria-label="Spoken hint ladder">
              <button type="button" className="btn-quiet" onClick={() => speakHint("Nudge: check the right side and keep both sides of the equation balanced.")}>Nudge</button>
              <button type="button" className="btn-quiet" onClick={() => speakHint(`Hint: ${fb.text}`)}>Hint</button>
              <button type="button" className="btn-quiet" disabled={ladderBusy} onClick={() => void showWorkedFirstStep()}>
                {ladderBusy ? "Checking example…" : "Hear a checked first step"}
              </button>
            </div>}
            {ladderText && fb.kind === "bad" && <p className="mt-2 text-sm text-muted" role="status">{ladderText}</p>}
          </div>
        )}
        {err && <p role="alert" className="mt-3 rounded-lg bg-error-soft px-3 py-2 text-error">{err}</p>}
        {st.chain.length > 1 && st.chain.at(-1)?.verification === "verified" && !submitted
          && <JustificationPrompt id={id} language={st.session.language} />}

        <div className="mt-6">
          {st.phase === "awaiting_confirmation" && st.pending ? (
            <ConfirmCard p={st.pending} busy={busy || queuedPending}
              onYes={() => run(() => api.confirm(id, { decision: "yes" }))}
              onNo={() => {
                rememberRejected(st.pending, st.session.language);
                return run(() => api.confirm(id, { decision: "no" }));
              }}
              onDigit={(hypothesis) => run(async () => {
                rememberRejected(st.pending, st.session.language);
                try { await api.confirm(id, { decision: "no" }); }
                catch (error) { if (!(error instanceof OfflineQueuedError)) throw error; }
                saveCorrection(hypothesis);
                return api.utterance(id, hypothesis, {
                  language: st.session.language, engine: "browser", source: "speech",
                });
              })} />
          ) : st.phase === "solved" ? (
            <section className="card animate-settle p-6 text-center">
              <p className="eyebrow">{t("stSolved", ui)}</p>
              <Equation className="my-2" label={spokenForReader(cur?.expression_display ?? "")}>{cur?.expression_display}</Equation>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button className="btn-primary" disabled={queuedPending} onClick={() => run(() => api.submit(id))}>{t("finish", ui)}</button>
                <button className="btn-quiet" disabled={busy || queuedPending} onClick={() => run(() => api.undo(id))}><Icon n="undo" size={18} /> {t("undo", ui)}</button>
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
                  <button className="btn-quiet" disabled={busy || queuedPending} onClick={() => run(() => api.undo(id))}><Icon n="undo" size={18} /> {t("undo", ui)}</button>
                  <button className="btn-quiet" disabled={busy || queuedPending} onClick={() => run(() => api.submit(id))}>{t("finish", ui)}</button>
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
            <VoiceDock status={voice.status} busy={busy || queuedPending} level={voice.level} interim={voice.interim} error={voice.error}
              label={dockLabel} onStart={() => { if (s.soundFeedback) playCue("listen"); voice.start(); }} onStop={voice.stop} onCancel={voice.cancel}
              onType={(x) => handleText(x, null, "typed")} onAudioFile={(file) => { void handleAudioFile(file); }} />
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
