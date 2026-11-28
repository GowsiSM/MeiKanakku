import { useMemo, type ReactNode } from "react";
import katex from "katex";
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

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className="mt-6 grid gap-3">
      <span className="sr-only-live">{label}</span>
      {[0, 1, 2].map((item) => <div key={item} className="card loading-card" aria-hidden="true">
        <span className="loading-line w-1/3" />
        <span className="loading-line mt-3 w-4/5" />
        <span className="loading-line mt-2 w-1/2" />
      </div>)}
    </div>
  );
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="card mt-5 grid justify-items-center gap-2 p-6 text-center">
      <span className="empty-illustration" aria-hidden="true"><Icon n="history" size={26} /></span>
      <p className="font-semibold">{title}</p>
      {detail && <p className="max-w-sm text-sm text-muted">{detail}</p>}
    </div>
  );
}

/** Mathematical expression with a spoken-friendly accessible name. */
export function Equation({ children, label, className = "" }: { children: ReactNode; label?: string; className?: string }) {
  const rendered = useMemo(() => {
    if (typeof children !== "string" || !children) return null;
    const tex = children
      .replace(/−/g, "-")
      .replace(/×/g, "\\times ")
      .replace(/÷/g, "\\div ")
      .replace(/\^(\d+)/g, "^{$1}")
      .replace(/\*/g, "\\cdot ")
      .replace(/(\d+)\s*\/\s*(\d+)/g, "\\frac{$1}{$2}");
    return katex.renderToString(tex, { throwOnError: false, output: "htmlAndMathml", strict: "ignore" });
  }, [children]);
  return (
    <p className={`eq ${className}`} lang="en" role="math" aria-label={label}>
      {rendered ? <span dangerouslySetInnerHTML={{ __html: rendered }} /> : children}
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
