import { useEffect, useState } from "react";
import { ReasoningCanvas } from "../components/ReasoningCanvas";
import { Equation, StatusBadge, spokenForReader } from "../components/ui";
import { Icon } from "../components/Icon";
import { api } from "../lib/api";
import { useSettings } from "../lib/settings";
import { ERROR_LABEL, t } from "../lib/i18n";
import type { Report } from "../lib/types";

export function ReportView({ id, teacher }: { id: string; teacher?: boolean }) {
  const { ui } = useSettings();
  const [rep, setRep] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { (teacher ? api.teacherDetail(id) : api.report(id)).then(setRep).catch((e) => setErr(e.message)); }, [id, teacher]);
  if (err) return <p role="alert" className="mt-8 rounded-lg bg-error-soft p-4 text-error">{err}</p>;
  if (!rep) return <p className="mt-8 text-muted" role="status">…</p>;
  const fi = rep.first_invalid_step;

  const download = () => {
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `meikanakku-${rep.session.id}.json`; a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="pt-4">
      <a href={teacher ? "#/teacher/submissions" : "#/work"} className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-forest"><Icon n="back" /> {t("back", ui)}</a>
      <header className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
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
      {rep.integrity && (
        <p className="mt-4 break-all text-xs text-muted">
          Integrity: {rep.integrity.head} · {rep.integrity.signed ? "HMAC-SHA256 signed" : "SHA-256 hash chain"}
        </p>
      )}
      <p className="mt-6 text-xs text-muted">{rep.note}</p>
    </div>
  );
}
