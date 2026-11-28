import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { t, type UiLang } from "../lib/i18n";
import type { Verification } from "../lib/types";

/** Status is always icon + word + colour, never colour alone. */
export function StatusBadge({ v, ui }: { v: Verification | "pending"; ui: UiLang }) {
  const map = {
    verified: { cls: "bg-verified-soft text-verified", icon: "check", label: t("verified", ui) },
    invalid: { cls: "bg-error-soft text-error", icon: "cross", label: t("invalid", ui) },
    warning: { cls: "bg-amber-soft text-amber", icon: "alert", label: t("warning", ui) },
    pending: { cls: "bg-sage text-muted", icon: "list", label: "…" },
  } as const;
  const m = map[v ?? "pending"];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${m.cls}`}>
      <Icon n={m.icon} size={14} /> {m.label}
    </span>
  );
}

/** Mathematical expression with a spoken-friendly accessible name. */
export function Equation({ children, label, className = "" }: { children: ReactNode; label?: string; className?: string }) {
  return (
    <p className={`eq ${className}`} lang="en" role="math" aria-label={label}>
      {children}
    </p>
  );
}

export function spokenForReader(expr: string): string {
  return expr.replace(/−/g, " minus ").replace(/×/g, " times ").replace(/÷/g, " divided by ")
    .replace(/\+/g, " plus ").replace(/=/g, " equals ").replace(/\^2/g, " squared ").replace(/\s+/g, " ").trim();
}

export function Waveform({ level, active }: { level: number; active: boolean }) {
  const bars = 21;
  return (
    <div className="flex h-14 items-center justify-center gap-1" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const centre = 1 - Math.abs(i - (bars - 1) / 2) / (bars / 2);
        const h = active ? 6 + centre * (6 + level * 44) * (0.6 + 0.4 * Math.sin(i * 1.7 + level * 9) ** 2) : 4;
        return <span key={i} className="w-1 rounded-full bg-forest transition-[height] duration-100" style={{ height: h, opacity: active ? 0.4 + centre * 0.6 : 0.25 }} />;
      })}
    </div>
  );
}
