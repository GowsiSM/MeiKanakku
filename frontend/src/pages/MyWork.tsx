import { useEffect, useState } from "react";
import { StatusBadge } from "../components/ui";
import { useSettings } from "../lib/settings";
import { api } from "../lib/api";
import { LANG_LABEL, t } from "../lib/i18n";
import type { HistoryItem } from "../lib/types";

export function MyWork() {
  const { s, ui } = useSettings();
  const [hist, setHist] = useState<HistoryItem[] | null>(null);
  useEffect(() => { if (s.studentName) api.history(s.studentName).then(setHist).catch(() => setHist([])); else setHist([]); }, [s.studentName]);
  return (
    <div className="mx-auto max-w-3xl pt-4">
      <h1 className="text-2xl font-bold text-forest">{t("history", ui)}</h1>
      {hist && hist.length === 0 && <p className="mt-6 text-muted">{t("noHistory", ui)}</p>}
      <ul className="mt-5 grid gap-3">
        {(hist ?? []).map((h) => (
          <li key={h.id}>
            <a className="card grid gap-1 p-4 hover:bg-sage/50 sm:grid-cols-[1fr_auto] sm:items-center" href={h.status === "active" ? `#/solve/${h.id}` : `#/report/${h.id}`}>
              <span>
                <span className="font-math text-xl">{h.problem ?? "—"}</span>
                <span className="mt-0.5 block text-sm text-muted">
                  {new Date(h.created_at).toLocaleDateString()} · {LANG_LABEL[h.language]} · {h.valid_steps} {t("steps", ui)}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <StatusBadge v={h.invalid_attempts ? "warning" : h.solved ? "verified" : null} ui={ui} />
                <span className="text-sm font-semibold text-forest">{t("viewReport", ui)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
