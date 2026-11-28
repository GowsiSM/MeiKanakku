import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { useSettings } from "../lib/settings";
import { t, LANG_LABEL, type Key } from "../lib/i18n";
import type { Lang } from "../lib/types";

export const go = (path: string) => { window.location.hash = path; };

interface Item { path: string; icon: Parameters<typeof Icon>[0]["n"]; label: Key; match: (r: string) => boolean }
const STUDENT: Item[] = [
  { path: "/", icon: "home", label: "navHome", match: (r) => r === "/" },
  { path: "/solve", icon: "mic", label: "navSolve", match: (r) => r.startsWith("/solve") },
  { path: "/work", icon: "history", label: "navWork", match: (r) => r.startsWith("/work") || r.startsWith("/report") },
  { path: "/settings", icon: "gear", label: "navSettings", match: (r) => r.startsWith("/settings") },
];
const TEACHER: Item[] = [
  { path: "/teacher", icon: "grid", label: "teacherOverview", match: (r) => r === "/teacher" },
  { path: "/teacher/submissions", icon: "list", label: "submissions", match: (r) => r.startsWith("/teacher/submissions") || /^\/teacher\/[a-f0-9]{6,}/.test(r) },
  { path: "/teacher/patterns", icon: "chart", label: "patterns", match: (r) => r.startsWith("/teacher/patterns") },
  { path: "/settings", icon: "gear", label: "navSettings", match: (r) => r.startsWith("/settings") },
];

function Brand({ compact }: { compact?: boolean }) {
  const { ui } = useSettings();
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest text-white"><Icon n="mic" size={20} /></span>
      {!compact && <span className="text-lg font-bold tracking-tight text-forest">{t("appName", ui)}</span>}
    </div>
  );
}

export function LanguagePicker({ id = "lang" }: { id?: string }) {
  const { s, set } = useSettings();
  return (
    <select id={id} aria-label={t("language", s.language === "ta" ? "ta" : s.language === "hi" ? "hi" : "en")}
      className="min-h-[44px] rounded-xl border border-line bg-surface px-3 text-sm font-medium"
      value={s.language} onChange={(e) => set({ language: e.target.value as Lang })}>
      {(Object.keys(LANG_LABEL) as Lang[]).map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
    </select>
  );
}

/** App frame: collapsible sidebar (lg), icon rail (md), top bar + bottom nav (mobile).
 *  `immersive` hides the bottom nav so the mic dock gets the space (active solving). */
export function Shell({ route, children, immersive, teacher }: { route: string; children: ReactNode; immersive?: boolean; teacher?: boolean }) {
  const { ui } = useSettings();
  const [collapsed, setCollapsed] = useState(false);
  const items = teacher ? TEACHER : STUDENT;
  const mobileItems = teacher ? TEACHER.slice(0, 3) : STUDENT;
  const wide = !collapsed;
  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to main content</a>

      {/* tablet + desktop sidebar */}
      <aside className={`no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface py-5 md:flex ${wide ? "md:w-rail lg:w-side" : "md:w-rail"} px-3`}>
        <div className="px-1"><span className="hidden lg:block">{wide ? <Brand /> : <Brand compact />}</span><span className="lg:hidden"><Brand compact /></span></div>
        <p className={`eyebrow mt-8 px-3 ${wide ? "hidden lg:block" : "hidden"}`}>{teacher ? t("navTeacher", ui) : "Workspace"}</p>
        <nav aria-label="Primary" className="mt-2 flex flex-col gap-1">
          {items.map((i) => {
            const on = i.match(route);
            return (
              <a key={i.path} href={`#${i.path}`} aria-current={on ? "page" : undefined} title={t(i.label, ui)}
                className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 font-medium leading-tight ${on ? "bg-sage text-forest" : "text-muted hover:bg-sage/60 hover:text-ink"}`}>
                <Icon n={i.icon} /><span className={wide ? "hidden lg:inline" : "hidden"}>{t(i.label, ui)}</span>
              </a>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col gap-1">
          <a href={teacher ? "#/" : "#/teacher"} className="flex min-h-[48px] items-center gap-3 rounded-xl px-3 font-medium text-muted hover:bg-sage/60">
            <Icon n="user" /><span className={wide ? "hidden lg:inline" : "hidden"}>{teacher ? t("navHome", ui) : t("navTeacher", ui)}</span>
          </a>
          <button className="hidden min-h-[48px] items-center gap-3 rounded-xl px-3 text-left font-medium text-muted hover:bg-sage/60 lg:flex"
            aria-pressed={collapsed} onClick={() => setCollapsed((c) => !c)}>
            <Icon n="panel" /><span className={wide ? "" : "hidden"}>{collapsed ? "Expand" : "Collapse"}</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* mobile top bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur md:hidden">
          {immersive ? (
            <a href="#/" className="flex min-h-[44px] items-center gap-1 font-semibold text-forest"><Icon n="back" /> {t("back", ui)}</a>
          ) : <Brand />}
          <LanguagePicker id="lang-m" />
        </header>
        <header className="no-print hidden items-center justify-end gap-3 px-8 py-4 md:flex">
          <LanguagePicker />
        </header>
        <main id="main" tabIndex={-1} className={`mx-auto w-full max-w-[1440px] flex-1 px-4 pb-8 md:px-7 lg:px-9 ${immersive ? "pb-[300px] md:pb-8" : "pb-24 md:pb-8"}`}>
          {children}
        </main>
        {!immersive && (
          <nav aria-label="Primary" className="no-print fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
            style={{ gridTemplateColumns: `repeat(${mobileItems.length},1fr)` }}>
            {mobileItems.map((i) => {
              const on = i.match(route);
              return (
                <a key={i.path} href={`#${i.path}`} aria-current={on ? "page" : undefined}
                  className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-xs font-semibold ${on ? "text-forest" : "text-muted"}`}>
                  <span className={`grid h-8 w-14 place-items-center rounded-full ${on ? "bg-sage" : ""}`}><Icon n={i.icon} /></span>{t(i.label, ui)}
                </a>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
