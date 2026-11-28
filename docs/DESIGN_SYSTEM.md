# Design system: Sage & Ink

One system for student and teacher. Tokens live in `frontend/src/index.css` (CSS variables) and are exposed to Tailwind in `tailwind.config.js`, so high-contrast mode swaps the whole palette by changing one attribute.

## Colour

| Token | Value | Use | Contrast |
|---|---|---|---|
| paper | `#F7F6F0` | page background | - |
| surface | `#FFFFFF` | cards | - |
| forest | `#174E3B` | primary actions, headings | 8.9:1 on paper |
| sage | `#EAF2E9` | listening surface, active nav, soft fills | - |
| ink | `#303A35` | body text | 10.9:1 on paper |
| muted | `#5E6B62` | secondary text | 5.2:1 on paper |
| verified | `#26734D` text / `#32865B` brand fill | verified steps | 5.8:1 on white, 4.9:1 on its soft fill |
| error | `#B24A3A` | invalid steps | 5.3:1 on white, 4.5:1 on its soft fill |
| amber | `#8A621C` text / `#D8B77B` fill | uncertain interpretation, no-progress | 5.5:1 on white, 4.7:1 on its soft fill |

The original brief used `#32865B`, `#C65D4B` and `#D8B77B` directly. Measured on white they give 4.5:1 (4.47), 4.1:1 and 1.9:1, so the first two fail or miss AA for body text and the amber fails badly. They are kept for fills and decoration only, and text roles use the darker values above. All ratios here were computed with the WCAG relative-luminance formula; the mic button's white-on-error is 5.3:1 and white-on-forest 9.6:1.

Status is never colour alone: every state has an icon and a word (`StatusBadge`).

High-contrast mode (`html[data-contrast="high"]`): white paper, black ink, black borders.

## Typography

| Role | Font |
|---|---|
| UI | Plus Jakarta Sans 400/500/600/700 |
| Tamil | Noto Sans Tamil (taller line-height 1.7 via `:lang(ta)`) |
| Hindi | Noto Sans Devanagari (line-height 1.65) |
| Equations | STIX Two Text (Cambria/Georgia fallback), `tnum` figures |

Equation size is `clamp(1.75rem, 5vw, 2.75rem)`; root font size scales 100-175% via the settings slider. Equations scroll horizontally rather than wrapping.

## Layout and breakpoints

| Device | Width | Layout |
|---|---|---|
| Mobile | <768 | single column, top bar, bottom nav; **bottom nav replaced by the mic dock while solving** |
| Tablet | 768-1023 | icon rail, main column, timeline as expandable section |
| Desktop | 1024+ | 232px sidebar (collapsible), workspace, 340px right panel |

Spacing is Tailwind's 4px scale; page padding 16 / 28 / 36px. Touch targets are at least 48px; the mic is 80px.

## Components

`Shell`, `VoiceDock` (mic + waveform + typed fallback), `ConfirmCard` (heard vs understood), `Timeline`, `ReasoningCanvas` + `Inspector` (teacher/report), `StatusBadge`, `Equation`, `Waveform`, `Announcer` (live regions).

## Motion

Waveform follows live input level. Cards settle in over 300ms. `prefers-reduced-motion` disables all animation. Nothing relies on the waveform: listening is also announced in text and by screen-reader live region.

## What we deliberately avoided

Chat bubbles, avatars, glow orbs, gradients, glassmorphism, dark full-screen backgrounds, nested rounded cards.
