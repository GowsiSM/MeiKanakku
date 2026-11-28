import { useState } from "react";
import { Equation, StatusBadge, spokenForReader } from "./ui";
import { useSettings } from "../lib/settings";
import { ERROR_LABEL, t } from "../lib/i18n";
import type { Report, ReportRecord } from "../lib/types";
import { speak } from "../lib/speech";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (<div><dt className="eyebrow">{label}</dt><dd className="mt-0.5 break-words">{children}</dd></div>);
}

/** Inspector: the three records are always shown separately and never merged. */
export function Inspector({ r }: { r: ReportRecord }) {
  const { ui, s } = useSettings();
  const ev = r.evidence as { prev_solution_set?: string; new_solution_set?: string } | null;
  const replay = () => speak(
    [r.confirmed_transcript ?? r.raw_asr_transcript, r.interpreted_expression, r.verification, r.hint]
      .filter(Boolean).join(". "),
    r.language ?? s.language,
    s.speak || s.eyesClosed,
  );
  return (
    <>
    <button className="btn-quiet mb-4 w-full" onClick={replay}>Read this step aloud</button>
    <dl className="grid gap-3 text-sm">
      <Field label={t("rawTranscript", ui)}>
        <span className="rounded bg-paper px-2 py-1 font-mono text-[13px]">{r.raw_asr_transcript ?? "—"}</span>
        {r.asr_engine && <span className="ml-2 text-xs text-muted">{r.asr_engine}{r.asr_confidence != null ? ` · ${Math.round(r.asr_confidence * 100)}%` : ""}</span>}
      </Field>
      {r.student_correction_transcript && <Field label="Student correction">{r.student_correction_transcript}</Field>}
      <Field label={t("confirmedTranscript", ui)}>{r.confirmed_transcript ?? "—"}</Field>
      {r.asr_hypotheses && r.asr_hypotheses.length > 1 && <Field label="Recognition alternatives">
        <span>{r.asr_hypotheses.join(" · ")}</span>
        {r.selected_hypothesis && <span className="block text-muted">Selected: {r.selected_hypothesis}</span>}
      </Field>}
      {r.digit_confirmation?.choices && <Field label="Digit clarification">
        {r.digit_confirmation.choices.join(" or ")}
      </Field>}
      <Field label={t("interpreted", ui)}><span className="font-math text-lg">{r.interpreted_expression ?? "—"}</span></Field>
      <Field label="SymPy check">
        <StatusBadge v={r.verification ?? "pending"} ui={ui} />
        {ev?.prev_solution_set && <p className="mt-1 text-xs text-muted">Previous: {ev.prev_solution_set} · New: {ev.new_solution_set}</p>}
      </Field>
      {r.error_category && <Field label="Error type">{ERROR_LABEL[r.error_category] ?? r.error_category}</Field>}
      {r.hint && <Field label="Hint given">{r.hint}</Field>}
    </dl>
    </>
  );
}

/** Reasoning Canvas: ordered timeline of every utterance + inspector (right column on lg, inline below). */
export function ReasoningCanvas({ rep, hideSuperseded = false }: { rep: Report; hideSuperseded?: boolean }) {
  const { ui } = useSettings();
  const recs = rep.records.filter((r) => !(hideSuperseded && r.state === "superseded" && !r.verification));
  const firstBad = rep.first_invalid_step?.id;
  const [sel, setSel] = useState<number | null>(firstBad ?? recs[0]?.id ?? null);
  const active = recs.find((r) => r.id === sel) ?? null;
  const activeIndex = Math.max(0, recs.findIndex((r) => r.id === sel));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      {recs.length > 1 && <div className="card p-4 lg:col-span-2">
        <label htmlFor="replay-step" className="mb-2 block font-semibold">Replay session steps</label>
        <input id="replay-step" type="range" min="0" max={recs.length - 1} step="1" value={activeIndex}
          className="w-full accent-[rgb(23,78,59)]"
          onChange={(event) => setSel(recs[Number(event.target.value)].id)} />
        <p className="text-sm text-muted" aria-live="polite">
          Step {activeIndex + 1} of {recs.length}{active?.id === firstBad ? " · first incorrect step" : ""}
        </p>
      </div>}
      <ol className="relative grid gap-3" aria-label={t("timeline", ui)}>
        {recs.map((r, i) => {
          const v = r.verification;
          const on = r.id === sel;
          const dot = v === "verified" ? "bg-verified" : v === "invalid" ? "bg-error" : v === "warning" ? "bg-amber" : "bg-muted/60";
          return (
            <li key={r.id} className="relative pl-9">
              {i < recs.length - 1 && <span className="absolute left-[13px] top-7 h-[calc(100%+0.75rem)] w-0.5 bg-line" aria-hidden="true" />}
              <span className={`absolute left-1.5 top-4 h-4 w-4 rounded-full ring-4 ring-paper ${dot}`} aria-hidden="true" />
              <button className={`card w-full p-4 text-left ${on ? "border-forest ring-1 ring-forest" : ""} ${r.state === "superseded" && !v ? "opacity-70" : ""}`}
                aria-expanded={on} onClick={() => setSel(on ? null : r.id)}>
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="eyebrow">{r.step_number != null ? `Step ${r.step_number}` : r.state === "superseded" ? "Replaced utterance" : "Utterance"}</span>
                  <StatusBadge v={v ?? "pending"} ui={ui} />
                </span>
                <Equation className="mt-1 !text-2xl" label={spokenForReader(r.interpreted_expression ?? "not understood")}>{r.interpreted_expression ?? "—"}</Equation>
                <span className="mt-1 block text-sm text-muted">“{r.raw_asr_transcript ?? "selected problem"}”</span>
                {r.hint && <span className="mt-2 block rounded-lg bg-amber-soft px-3 py-2 text-sm text-ink">{r.hint}</span>}
              </button>
              {on && <div className="card mt-2 p-4 lg:hidden"><Inspector r={r} /></div>}
            </li>
          );
        })}
      </ol>
      <aside className="hidden lg:block" aria-label="Step inspector">
        <div className="card sticky top-6 p-5">
          <p className="eyebrow mb-3">Inspector</p>
          {active ? <Inspector r={active} /> : <p className="text-sm text-muted">Select a step to see what was spoken, understood and verified.</p>}
        </div>
      </aside>
    </div>
  );
}
