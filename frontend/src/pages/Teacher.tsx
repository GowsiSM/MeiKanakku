import { useEffect, useState } from "react";
import { EmptyState, LoadingState, StatusBadge } from "../components/ui";
import { api, setTeacherPin } from "../lib/api";
import { useSettings } from "../lib/settings";
import { ERROR_LABEL, LANG_LABEL, t } from "../lib/i18n";
import type { Insights, Submission, WeeklyDigest } from "../lib/types";

function Gate({ onOk }: { onOk: () => void }) {
  const { ui } = useSettings();
  const [pin, setPin] = useState(""); const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setTeacherPin(pin);
    try { await api.teacherInsights(); try { sessionStorage.setItem("gv.pin", pin); } catch { /* ignore */ } onOk(); }
    catch { setErr("Incorrect PIN"); setTeacherPin(""); }
  };
  return (
    <form onSubmit={submit} className="card mx-auto mt-12 grid max-w-sm gap-3 p-6">
      <label htmlFor="pin" className="font-semibold">{t("pin", ui)}</label>
      <input id="pin" type="password" inputMode="numeric" className="input" value={pin} onChange={(e) => setPin(e.target.value)} autoFocus />
      {err && <p role="alert" className="text-sm text-error">{err}</p>}
      <button className="btn-primary" type="submit">{t("enter", ui)}</button>
    </form>
  );
}

export function useTeacherAuth() {
  const [ok, setOk] = useState(false);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    let saved = ""; try { saved = sessionStorage.getItem("gv.pin") ?? ""; } catch { /* ignore */ }
    setTeacherPin(saved);
    api.teacherInsights().then(() => setOk(true)).catch(() => setOk(false)).finally(() => setChecked(true));
  }, []);
  return { ok, checked, gate: <Gate onOk={() => setOk(true)} /> };
}

function Stat({ label, value }: { label: string; value: number }) {
  return (<div className="card p-5"><p className="eyebrow">{label}</p><p className="mt-1 text-4xl font-bold text-forest">{value}</p></div>);
}

export function TeacherOverview() {
  const { ui } = useSettings();
  const [ins, setIns] = useState<Insights | null>(null);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [digest, setDigest] = useState<WeeklyDigest | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [exportError, setExportError] = useState("");
  const exportRecordings = async () => {
    setExportError("");
    try {
      const archive = await api.datasetArchive();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(archive);
      link.download = "meikanakku-speech-dataset.zip";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (e) { setExportError((e as Error).message); }
  };
  useEffect(() => {
    Promise.all([api.teacherInsights(), api.teacherSubmissions(), api.teacherDigest()])
      .then(([insights, submissions, weekly]) => {
        setIns(insights); setSubs(submissions); setDigest(weekly);
      })
      .catch((e) => setErr((e as Error).message))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <LoadingState label="Loading teacher dashboard" />;
  if (err) return <p role="alert" className="mt-4 rounded-lg bg-error-soft p-3 text-error">{err}</p>;
  const max = Math.max(1, ...(ins?.error_patterns.map((p) => p.count) ?? [1]));
  return (
    <div className="pt-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-forest">{t("teacherOverview", ui)}</h1>
        <button type="button" className="btn-quiet" onClick={() => void exportRecordings()}>Export consented speech recordings</button>
      </header>
      {exportError && <p role="alert" className="mt-2 text-sm text-error">{exportError}</p>}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Stat label={t("submissions", ui)} value={ins?.total_submissions ?? 0} />
        <Stat label={t("stSolved", ui)} value={ins?.solved ?? 0} />
        <Stat label={t("needsReview", ui)} value={ins?.needs_review ?? 0} />
      </div>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="rs"><h2 id="rs" className="eyebrow mb-2">{t("needsReview", ui)}</h2><SubmissionList subs={subs.filter((s) => s.needs_review).slice(0, 5)} /></section>
        <section aria-labelledby="ep"><h2 id="ep" className="eyebrow mb-2">{t("patterns", ui)}</h2><Patterns ins={ins} max={max} /></section>
      </div>
      <section className="card mt-8 p-5" aria-labelledby="weekly-digest">
        <h2 id="weekly-digest" className="font-semibold">Last 7 days · teacher digest</h2>
        <p className="mt-1 text-sm text-muted">
          {digest ? `${digest.submission_count} submissions from ${digest.student_count} students` : "Loading weekly summary…"}
        </p>
        {digest && (digest.error_patterns.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {digest.error_patterns.map((p) => <li key={p.category} className="rounded-lg bg-paper p-3 text-sm">
            <span className="font-semibold">{p.count}</span> {p.label}
          </li>)}
        </ul> : <p className="mt-3 text-sm text-muted">No recorded errors in this period.</p>)}
        <p className="mt-3 text-xs text-muted">Generated when this dashboard is opened; summaries come from recorded verification categories.</p>
      </section>
    </div>
  );
}

function Patterns({ ins, max }: { ins: Insights | null; max: number }) {
  if (!ins?.error_patterns.length) return <EmptyState title="No error patterns yet" detail="Patterns appear after students submit their work." />;
  return (
    <ul className="grid gap-3">
      {ins.error_patterns.map((p) => (
        <li key={p.category} className="card p-4">
          <div className="flex justify-between gap-3"><span className="font-semibold">{p.label}</span><span>{p.count}</span></div>
          <div className="mt-2 h-2 rounded-full bg-sage" role="presentation"><div className="h-2 rounded-full bg-forest" style={{ width: `${(p.count / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function TeacherPatterns() {
  const { ui } = useSettings();
  const [ins, setIns] = useState<Insights | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.teacherInsights().then(setIns).catch((e) => setErr((e as Error).message)); }, []);
  if (err) return <p role="alert" className="mt-4 text-error">{err}</p>;
  if (!ins) return <LoadingState label="Loading teacher error patterns" />;
  return (<div className="mx-auto max-w-2xl pt-4"><h1 className="mb-4 text-2xl font-bold text-forest">{t("patterns", ui)}</h1>
    <Patterns ins={ins} max={Math.max(1, ...(ins?.error_patterns.map((p) => p.count) ?? [1]))} /></div>);
}

function SubmissionList({ subs }: { subs: Submission[] }) {
  const { ui } = useSettings();
  if (!subs.length) return <p className="text-muted">—</p>;
  return (
    <ul className="grid gap-3">
      {subs.map((s) => (
        <li key={s.id}>
          <a href={`#/teacher/${s.id}`} className="card grid gap-1 p-4 hover:bg-sage/50 sm:grid-cols-[1fr_auto] sm:items-center">
            <span>
              <span className="font-semibold">{s.student_name}</span> <span className="text-sm text-muted">· {LANG_LABEL[s.language]}</span>
              <span className="block font-math text-xl">{s.problem}</span>
              {s.first_error_category && <span className="text-sm text-muted">{ERROR_LABEL[s.first_error_category]}</span>}
            </span>
            <StatusBadge v={s.needs_review ? "invalid" : "verified"} ui={ui} />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function TeacherSubmissions() {
  const { ui } = useSettings();
  const [subs, setSubs] = useState<Submission[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.teacherSubmissions().then(setSubs).catch((e) => setErr((e as Error).message)); }, []);
  return (<div className="mx-auto max-w-3xl pt-4"><h1 className="mb-4 text-2xl font-bold text-forest">{t("submissions", ui)}</h1>
    {err && <p role="alert" className="mb-3 text-error">{err}</p>}
    {!subs && !err && <LoadingState label="Loading student submissions" />}
    {subs && (subs.length ? <SubmissionList subs={subs} /> : <EmptyState title="No submissions yet" />)}</div>);
}
