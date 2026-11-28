import { useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { EmptyState, LoadingState, StatusBadge } from "../components/ui";
import { useSettings } from "../lib/settings";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { HistoryItem } from "../lib/types";
import { go } from "../components/Shell";

export function Home() {
  const { s, set, ui } = useSettings();
  const [hist, setHist] = useState<HistoryItem[] | null>(null);
  const [historyError, setHistoryError] = useState("");
  useEffect(() => {
    setHistoryError("");
    if (s.studentName) {
      setHist(null);
      api.history(s.studentName).then(setHist).catch((e) => setHistoryError((e as Error).message));
    }
    else setHist([]);
  }, [s.studentName]);
  const active = (hist ?? []).find((h) => h.status === "active");
  const recent = (hist ?? []).filter((h) => h.solved).slice(0, 4);
  const journey = ["Listen", "Understand", "Confirm", "Verify", "Learn"];

  return (
    <div className="mx-auto max-w-2xl pt-6 md:pt-12">
      <p className="eyebrow">{t("tagline", ui)}</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-forest md:text-4xl">
        {t("greeting", ui)}{s.studentName ? `, ${s.studentName}` : ""}.
      </h1>
      {historyError && <p role="alert" className="mt-3 rounded-lg bg-error-soft p-3 text-error">{historyError}</p>}
      {s.studentName && hist === null && !historyError && <LoadingState label="Loading your sessions" />}

      <section className="journey-map mt-6" aria-label="Learning journey: Listen, Understand, Confirm, Verify, Learn">
        <svg className="journey-path" viewBox="0 0 600 90" preserveAspectRatio="none" aria-hidden="true">
          <path d="M24 45 C90 0 130 90 200 45 S310 0 375 45 S490 90 576 45" />
        </svg>
        <ol className="journey-stations">
          {journey.map((step, index) => (
            <li key={step} aria-current={index === 0 ? "step" : undefined} className={index === 0 ? "journey-current" : ""}>
              <span className="journey-dot" aria-hidden="true">{index === 0 ? <Icon n="mic" size={18} /> : index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="card mt-8 p-6 md:p-8">
        {!s.studentName && (
          <div className="mb-6">
            <label htmlFor="name" className="mb-1 block text-sm font-semibold">{t("yourName", ui)}</label>
            <input id="name" className="input" autoComplete="given-name" onBlur={(e) => set({ studentName: e.target.value.trim() })}
              onKeyDown={(e) => e.key === "Enter" && set({ studentName: (e.target as HTMLInputElement).value.trim() })} />
          </div>
        )}
        <button className="btn-primary min-h-[64px] w-full text-lg" onClick={() => go("/solve")}>
          <Icon n="mic" size={26} /> {t("startSpeaking", ui)}
        </button>
        <div className="hero-equation mt-5" aria-hidden="true">
          <span className="hero-wave"><i /><i /><i /><i /><i /><i /><i /></span>
          <span className="hero-arrow">→</span>
          <span className="font-math text-xl text-forest">2x + 4 = 10</span>
        </div>
        <p className="mt-3 text-center text-sm text-muted">{t("chooseProblem", ui)} · {t("speakNewProblem", ui)}</p>
      </div>

      {active && (
        <button className="card mt-4 flex w-full items-center justify-between gap-3 p-5 text-left hover:bg-sage/50" onClick={() => go(`/solve/${active.id}`)}>
          <span><span className="eyebrow block">{t("continueLast", ui)}</span><span className="font-math text-xl">{active.problem ?? "—"}</span></span>
          <Icon n="chevron" />
        </button>
      )}

      {s.studentName && hist !== null && !historyError && (
        <section className="mt-8" aria-labelledby="recent">
          <h2 id="recent" className="eyebrow mb-2">{t("recent", ui)}</h2>
          {recent.length === 0 && <EmptyState title={t("noHistory", ui)} detail="Your completed sessions and reports will appear here." />}
          <ul className="grid gap-2">
            {recent.map((h) => (
              <li key={h.id}><a className="card flex items-center justify-between gap-3 p-4 hover:bg-sage/50" href={`#/report/${h.id}`}>
                <span className="font-math text-lg">{h.problem}</span><StatusBadge v="verified" ui={ui} />
              </a></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
