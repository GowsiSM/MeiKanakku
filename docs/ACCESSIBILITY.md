# Accessibility requirements

Primary users include blind and low-vision students, so these are product requirements, not polish.

## Implemented in this codebase

| Requirement | Where |
|---|---|
| Every state change announced via `aria-live` (polite; assertive for invalid steps) | `Announcer.tsx`, `Solve.tsx` |
| Spoken feedback (speech synthesis) for read-back, verification and hints, with a settings switch | `speech.ts`, `Settings.tsx` |
| Spoken confirmation: read-back "Did you mean..." then yes/no by voice, button or Y/N key | `ConfirmCard`, `service.confirm` |
| Voice-first operation: Space toggles mic, Esc cancels, Y/N confirm | `Solve.tsx` |
| Persistent, visible stop and cancel while recording | `VoiceDock.tsx` |
| Typed fallback always available | `VoiceDock.tsx` |
| No auto-navigation; no step is accepted without explicit confirmation | `service.py` |
| No information by colour alone (icon + text on every status) | `StatusBadge` |
| Equations have `role="math"` and a spoken `aria-label` (`2x plus 4 equals 10`) | `ui.tsx` |
| Skip link, `<main>` focus on route change, landmarks, `aria-current` nav | `Shell.tsx`, `App.tsx` |
| Full keyboard use; visible 3px focus ring | `index.css` |
| High-contrast mode, text and equation scaling to 175% | `Settings.tsx`, `index.css` |
| Reduced motion | `index.css` |
| Touch targets >= 48px | `.btn`, `.input` |
| Tamil and Devanagari fonts with adjusted line-height | `index.css` |

## Not yet done (needs real-user testing)

- Testing with NVDA, JAWS, VoiceOver and TalkBack. Live-region behaviour differs between them.
- Full voice navigation (for example "go to my work"). Voice currently covers solving and confirmation only.
- Tamil/Hindi speech-synthesis voice availability depends on the device; the app falls back silently when none is installed. Test on target devices.
- A formal WCAG 2.2 AA audit and colour-contrast measurement.
- Mathematical output in MathML or Braille. Equations are plain text in a math font plus a spoken label.

## Manual test script

1. Unplug the mouse; complete a full problem with keyboard only.
2. Turn on a screen reader, close eyes, solve `2x + 4 = 10`. Every state must be audible without looking.
3. 200% browser zoom and 175% app text: nothing clipped, no horizontal page scroll.
4. High-contrast mode on every page.
5. Deny the microphone: the typed fallback must still complete a session.
