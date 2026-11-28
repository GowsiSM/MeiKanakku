import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang } from "./types";
import { uiLangOf, type UiLang } from "./i18n";

export interface Settings {
  language: Lang; studentName: string; speak: boolean; contrast: "normal" | "high";
  textScale: number; asrMode: "browser" | "server"; eyesClosed: boolean; soundFeedback: boolean;
  recognitionFeedbackOptIn: boolean;
}
const DEFAULTS: Settings = {
  language: "ta-en", studentName: "", speak: true, contrast: "normal",
  textScale: 1, asrMode: "browser", eyesClosed: false, soundFeedback: true, recognitionFeedbackOptIn: false,
};
const KEY = "gv.settings.v1";

function load(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return DEFAULTS; }
}

interface Ctx { s: Settings; set: (p: Partial<Settings>) => void; ui: UiLang }
const C = createContext<Ctx>(null as unknown as Ctx);
export const useSettings = () => useContext(C);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(load);
  const set = (p: Partial<Settings>) => setS((o) => ({ ...o, ...p }));
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
    const el = document.documentElement;
    el.dataset.contrast = s.contrast;
    el.dataset.eyesClosed = String(s.eyesClosed);
    el.style.setProperty("--text-scale", String(s.textScale));
    el.lang = uiLangOf(s.language);
  }, [s]);
  const value = useMemo(() => ({ s, set, ui: uiLangOf(s.language) }), [s]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
