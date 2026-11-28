/** Sage & Ink design tokens. Colours reference CSS variables so high-contrast mode can swap them. */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    screens: { sm: "640px", md: "768px", lg: "1024px", xl: "1280px" },
    extend: {
      colors: {
        paper: v("paper"), surface: v("surface"), forest: v("forest"), sage: v("sage"),
        verified: v("verified"), error: v("error"), amber: v("amber"), ink: v("ink"),
        muted: v("muted"), line: v("line"), "verified-soft": v("verified-soft"),
        "error-soft": v("error-soft"), "amber-soft": v("amber-soft"),
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Tamil"', '"Noto Sans Devanagari"', "system-ui", "sans-serif"],
        math: ['"STIX Two Math"', '"STIX Two Text"', "Cambria", "Georgia", "serif"],
      },
      fontSize: { eq: ["clamp(1.75rem, 5vw, 2.75rem)", { lineHeight: "1.15", fontWeight: "600" }] },
      borderRadius: { card: "14px" },
      spacing: { rail: "72px", side: "232px", panel: "320px" },
      keyframes: {
        settle: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        ring: { "0%": { transform: "scale(1)", opacity: ".45" }, "100%": { transform: "scale(1.9)", opacity: "0" } },
      },
      animation: { settle: "settle .3s ease-out both", ring: "ring 1.6s ease-out infinite" },
    },
  },
  plugins: [],
};
