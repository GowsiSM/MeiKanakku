import { useSettings } from "../lib/settings";
import { LANG_LABEL, t } from "../lib/i18n";
import { browserAsrSupported } from "../lib/speech";
import type { Lang } from "../lib/types";

export function SettingsPage() {
  const { s, set, ui } = useSettings();
  return (
    <div className="mx-auto max-w-xl pt-4">
      <h1 className="text-2xl font-bold text-forest">{t("settingsTitle", ui)}</h1>
      <div className="card mt-6 grid gap-6 p-6">
        <div>
          <label htmlFor="sn" className="mb-1 block text-sm font-semibold">{t("yourName", ui)}</label>
          <input id="sn" className="input" value={s.studentName} onChange={(e) => set({ studentName: e.target.value })} />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t("language", ui)}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
              <label key={l} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-4 ${s.language === l ? "border-forest bg-sage" : "border-line"}`}>
                <input type="radio" name="lang" className="h-5 w-5 accent-[rgb(23,78,59)]" checked={s.language === l} onChange={() => set({ language: l })} />{LANG_LABEL[l]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("speakFeedback", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.speak} onChange={(e) => set({ speak: e.target.checked })} />
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("eyesClosed", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.eyesClosed} onChange={(e) => set({ eyesClosed: e.target.checked })} />
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("soundFeedback", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.soundFeedback} onChange={(e) => set({ soundFeedback: e.target.checked })} />
        </label>
        <label className="flex min-h-[48px] items-center justify-between gap-4">
          <span className="font-semibold">{t("highContrast", ui)}</span>
          <input type="checkbox" role="switch" className="h-6 w-6 accent-[rgb(23,78,59)]" checked={s.contrast === "high"} onChange={(e) => set({ contrast: e.target.checked ? "high" : "normal" })} />
        </label>
        <div>
          <label htmlFor="ts" className="mb-1 block text-sm font-semibold">{t("textSize", ui)} ({Math.round(s.textScale * 100)}%)</label>
          <input id="ts" type="range" min="1" max="1.75" step="0.125" className="w-full accent-[rgb(23,78,59)]" value={s.textScale} onChange={(e) => set({ textScale: Number(e.target.value) })} />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t("asrMode", ui)}</legend>
          {(["browser", "server"] as const).map((m) => (
            <label key={m} className="flex min-h-[44px] items-center gap-3">
              <input type="radio" name="asr" className="h-5 w-5 accent-[rgb(23,78,59)]" checked={s.asrMode === m} onChange={() => set({ asrMode: m })} />
              {m === "browser" ? t("asrBrowser", ui) : t("asrServer", ui)}
            </label>
          ))}
          {!browserAsrSupported() && <p className="mt-2 rounded-lg bg-amber-soft px-3 py-2 text-sm">{t("noSpeechApi", ui)}</p>}
        </fieldset>
      </div>
    </div>
  );
}
