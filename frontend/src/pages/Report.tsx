import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ReasoningCanvas } from "../components/ReasoningCanvas";
import { Equation, LoadingState, StatusBadge, spokenForReader } from "../components/ui";
import { Icon } from "../components/Icon";
import { api } from "../lib/api";
import { useSettings } from "../lib/settings";
import { ERROR_LABEL, t } from "../lib/i18n";
import type { IntegrityCheck, PracticeSet, Report, TeacherComment } from "../lib/types";
import { useVoice } from "../lib/speech";
import { go } from "../components/Shell";

export function ReportView({ id, teacher }: { id: string; teacher?: boolean }) {
  const { ui } = useSettings();
  const [rep, setRep] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [seal, setSeal] = useState<IntegrityCheck | null>(null);
  const [qr, setQr] = useState("");
  const [sealError, setSealError] = useState("");
  const [qrError, setQrError] = useState("");
  const [practice, setPractice] = useState<PracticeSet | null>(null);
  const [practiceErr, setPracticeErr] = useState("");
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [comments, setComments] = useState<TeacherComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [commentStep, setCommentStep] = useState<number | null>(null);
  const [commentError, setCommentError] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const voiceRef = useRef<{ done: () => void } | null>(null);
  const commentVoice = useVoice(rep?.session.language ?? "en", "browser", (captured) => {
    if (captured.text) setCommentText((text) => `${text}${text ? " " : ""}${captured.text}`.trim());
    voiceRef.current?.done();
  });
  voiceRef.current = commentVoice;
  useEffect(() => { (teacher ? api.teacherDetail(id) : api.report(id)).then(setRep).catch((e) => setErr(e.message)); }, [id, teacher]);
  useEffect(() => {
    if (teacher) api.teacherComments(id).then(setComments).catch((e) => setCommentError((e as Error).message));
  }, [id, teacher]);
  useEffect(() => {
    api.verifyReport(id).then(setSeal).catch((e) => setSealError((e as Error).message));
    const token = api.verificationToken(id);
    if (token) {
      const url = `${window.location.origin}/#/verify/${id}?token=${encodeURIComponent(token)}`;
      QRCode.toDataURL(url, { width: 176, margin: 2, errorCorrectionLevel: "M" })
        .then(setQr).catch((e: unknown) => setQrError((e as Error).message));
    }
  }, [id]);
  if (err) return <p role="alert" className="mt-8 rounded-lg bg-error-soft p-4 text-error">{err}</p>;
  if (!rep) return <LoadingState label="Loading reasoning report" />;
  const fi = rep.first_invalid_step;

  const download = () => {
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `meikanakku-${rep.session.id}.json`; a.click();
    URL.revokeObjectURL(a.href);
  };
  const loadPractice = async () => {
    setPracticeBusy(true); setPracticeErr("");
    try { setPractice(await api.practice(id)); } catch (e) { setPracticeErr((e as Error).message); }
    finally { setPracticeBusy(false); }
  };
  const startPractice = async (problem: string) => {
    try {
      const session = await api.createSession(rep.session.student_name, rep.session.language, undefined, problem);
      go(`/solve/${session.session.id}`);
    } catch (e) { setPracticeErr((e as Error).message); }
  };
  const saveComment = async () => {
    if (commentStep === null || !commentText.trim()) return;
    setCommentBusy(true); setCommentError("");
    try {
      const saved = await api.addTeacherComment(id, commentStep, commentText.trim());
      setComments((current) => [...current, saved]);
      setCommentText("");
    } catch (e) { setCommentError((e as Error).message); }
    finally { setCommentBusy(false); }
  };

  return (
    <div className="pt-4">
      <a href={teacher ? "#/teacher/submissions" : "#/work"} className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-forest"><Icon n="back" /> {t("back", ui)}</a>
      <header className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-forest">Reasoning report</h1>
          <p className="eyebrow">{rep.session.student_name} · {new Date(rep.session.created_at).toLocaleString()}</p>
          <Equation label={spokenForReader(rep.problem ?? "")} className="mt-1">{rep.problem}</Equation>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge v={rep.solved ? "verified" : "warning"} ui={ui} />
            <span>{rep.valid_steps} {t("steps", ui)} · {rep.invalid_attempts} {t("invalid", ui).toLowerCase()}</span>
            {rep.final_answer && <span>Final answer: <span className="font-math text-lg">{rep.final_answer}</span></span>}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a className="btn-quiet" href={api.reportHtmlUrl(id)} target="_blank" rel="noreferrer"><Icon n="print" size={18} /> HTML / PDF</a>
          <a className="btn-quiet" href={api.reportCsvUrl(id)} target="_blank" rel="noreferrer">CSV</a>
          <button className="btn-quiet" onClick={download}>JSON</button>
        </div>
      </header>

      {fi && (
        <section className="mt-6 rounded-card border border-error/40 bg-error-soft p-4" aria-labelledby="fi">
          <h2 id="fi" className="flex items-center gap-2 font-semibold"><Icon n="alert" size={20} /> First incorrect step</h2>
          <Equation className="mt-1 !text-2xl">{fi.interpreted_expression}</Equation>
          <p className="text-sm">“{fi.raw_asr_transcript}” — {ERROR_LABEL[fi.error_category ?? ""] ?? "Not equivalent"}</p>
          {fi.hint && <p className="mt-1 text-sm">{fi.hint}</p>}
        </section>
      )}
      <section className="mt-8" aria-label={t("timeline", ui)}>
        <h2 className="eyebrow mb-3">{t("timeline", ui)}</h2>
        <ReasoningCanvas rep={rep} />
      </section>
      {teacher && <section className="card mt-6 grid gap-3 p-4" aria-labelledby="teacher-comments">
        <h2 id="teacher-comments" className="font-semibold">Teacher voice comments (transcript only)</h2>
        <p className="text-sm text-muted">Speak or type a short note for a step. Only the text transcript is stored; no audio is retained.</p>
        <label className="grid gap-1 text-sm font-semibold">Attach to step
          <select className="input" value={commentStep ?? ""} onChange={(e) => setCommentStep(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Choose a step</option>
            {rep.records.map((record) => <option key={record.id} value={record.id}>Step {record.step_number ?? "—"} · {record.interpreted_expression ?? "unparsed"}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Comment
          <textarea className="input min-h-24" maxLength={500} value={commentText} onChange={(e) => setCommentText(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-quiet" disabled={commentVoice.status === "processing"}
            onClick={() => commentVoice.status === "listening" ? commentVoice.stop() : void commentVoice.start()}>
            {commentVoice.status === "listening" ? "Stop voice comment" : "Record voice comment"}
          </button>
          <button type="button" className="btn-primary" disabled={commentBusy || commentStep === null || !commentText.trim()} onClick={() => void saveComment()}>
            {commentBusy ? "Saving…" : "Save comment"}
          </button>
        </div>
        {commentVoice.error && <p role="alert" className="text-sm text-error">Voice input error: {commentVoice.error}</p>}
        {commentError && <p role="alert" className="text-sm text-error">{commentError}</p>}
        {comments.map((comment) => <article key={comment.id} className="rounded-lg bg-paper p-3 text-sm">
          <p className="eyebrow">Step {rep.records.find((record) => record.id === comment.step_id)?.step_number ?? "—"} · {new Date(comment.created_at).toLocaleString()}</p>
          <p className="mt-1">{comment.comment_text}</p>
        </article>)}
      </section>}
      {rep.integrity && (
        <section className="card mt-5 grid gap-4 p-4 sm:grid-cols-[1fr_auto]" aria-labelledby="integrity-title">
          <div>
            <h2 id="integrity-title" className="font-semibold">Report integrity</h2>
            <p className="mt-1 text-sm" role={sealError ? "alert" : "status"}>
              {sealError || seal?.message || "Checking the saved report seal…"}
            </p>
            <p className="mt-2 break-all text-xs text-muted">
              {rep.integrity.signed ? "HMAC-SHA256 signed" : "SHA-256 hash seal"} · {rep.integrity.head}
            </p>
            {rep.integrity.sealed && <a className="btn-quiet mt-3" href={api.verificationToken(id)
              ? `#/verify/${id}?token=${encodeURIComponent(api.verificationToken(id) ?? "")}` : `#/verify/${id}`}>Open tamper check</a>}
            {!rep.integrity.sealed && <p className="mt-2 text-sm text-muted">Submit this session to seal the report.</p>}
          </div>
          {rep.integrity.sealed && qr && <a href={`#/verify/${id}?token=${encodeURIComponent(api.verificationToken(id) ?? "")}`} className="flex items-center gap-3 text-sm font-medium text-forest">
            <img src={qr} alt={`QR code linking to the integrity check for session ${id}`} width="112" height="112" />
            <span className="hidden sm:inline">Scan to check report integrity</span>
          </a>}
          {rep.integrity.sealed && qrError && <p role="alert" className="text-sm text-error">QR code could not be generated: {qrError}</p>}
        </section>
      )}
      {!teacher && <section className="mt-6" aria-labelledby="practice-heading">
        <button id="practice-heading" className="btn-quiet" onClick={loadPractice} disabled={practiceBusy}>
          {practiceBusy ? "Creating verified practice…" : "Practice from this mistake"}
        </button>
        {practiceErr && <p role="alert" className="mt-2 text-sm text-error">{practiceErr}</p>}
        {practice && <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {practice.items.map((item, index) => <article key={`${item.problem}-${index}`} className="card p-4">
            <p className="eyebrow">{practice.label} · {index + 1}</p>
            <Equation className="mt-2 !text-2xl">{item.problem}</Equation>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-semibold text-forest">Show checked answer</summary>
              <p className="mt-2 text-muted">First step: {item.correct_step}<br />Solution: {item.final_answer}</p>
            </details>
            <button className="btn-primary mt-3 w-full" onClick={() => startPractice(item.problem)}>Try this one</button>
          </article>)}
        </div>}
      </section>}
      <p className="mt-6 text-xs text-muted">{rep.note}</p>
    </div>
  );
}

export function VerificationPage({ id, token }: { id: string; token?: string | null }) {
  const [result, setResult] = useState<IntegrityCheck | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.verifyReport(id, token).then(setResult).catch((e) => setError(e.message)); }, [id, token]);
  return (
    <div className="mx-auto max-w-xl pt-8">
      <a href={`#/report/${id}`} className="btn-quiet">Back to report</a>
      <section className={`card mt-5 p-6 ${result?.verified ? "border-verified" : "border-error"}`} aria-live="polite">
        <h1 className="text-2xl font-bold text-forest">Report tamper check</h1>
        {error ? <p role="alert" className="mt-3 text-error">{error}</p>
          : !result ? <p role="status" className="mt-3 text-muted">Checking saved report integrity…</p>
            : <><p className={`mt-3 text-lg font-semibold ${result.verified ? "text-verified" : "text-error"}`}>
              {result.verified && result.signed ? "Verified, unedited" : result.verified ? "Hash matches saved seal (unsigned)" : result.sealed ? "Could not verify report" : "Not sealed"}
            </p><p className="mt-2">{result.message}</p>
              <p className="mt-3 break-all font-mono text-xs text-muted">Current: {result.head}<br />Sealed: {result.sealed_head ?? "not sealed"}</p>
            </>}
      </section>
    </div>
  );
}
