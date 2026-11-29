# Three-minute demo script

## Before the demo

- Start with `make demo`; it seeds three local teacher reports and opens the student app. The local demo uses a default teacher PIN of `2468` unless overridden. Never reuse demo credentials or secrets outside a local demo.
- Confirm the backend, browser microphone permission, and configured ASR path. The saved-audio fallback still needs internet and server ASR.
- Use a test account/name only. Do not record real children or non-consenting participants.
- Prepare a backup screen recording of the same flow before presenting; do not invent or label a synthetic transcript as participant speech.

## Run of show

**0:00–0:25 — The journey**

Show the Listen → Understand → Confirm → Verify → Learn path. Start a two-step equation, `2x + 4 = 10`, and explain that the student—not the app—states each step.

**0:25–1:05 — Tanglish and confirmation**

Say a checked Tanglish phrase such as “irandu pakkamum naalu kazhikka.” Show the words-to-token interpretation and the read-back. Confirm only after checking it. If the chosen ASR/browser produces an ambiguous digit with alternatives, show the digit-choice prompt; otherwise demonstrate the ordinary “No” → corrected utterance loop without claiming that every utterance triggers digit clarification.

**1:05–1:45 — A deliberate mistake**

After the verified `2x = 6`, say “x equals six.” Confirm the read-back. Show the invalid result and the unchanged solution chain; point out the balance explanation and first-error record.

**1:45–2:20 — Recovery**

Say “x equals three,” confirm, and finish the session. Explain that the app checks each submitted result with SymPy rather than merely solving the equation for the student.

If browser ASR provides competing alternatives during the recovery, use the displayed math-valid selection notice as the recovery moment, check the heard-versus-understood card, and confirm or correct it. Do not claim this will happen on every browser or utterance.

**2:20–3:00 — Teacher evidence**

Open the report. Show the first incorrect step, reasoning timeline, CSV/print export, hash-chain integrity status, and QR link to the verification route. State clearly that the QR check validates saved-report integrity, not the identity or correctness of the original speech.

## Recovery plan

- **Microphone unavailable:** use “Type instead.” If server ASR is reachable, choose a saved audio file; it is sent for transient transcription and is not retained by that endpoint.
- **Network/server unavailable:** use the typed fallback only for an already active session and avoid promising a successful sync until connectivity returns. Session creation and server ASR require connectivity; offline mutations queue only while the browser reports itself offline.
- **No real ASR model or ambiguous-digit example:** use the typed Tanglish phrase and describe digit clarification as a supported path, not a measured capability. Never present synthetic parser scores as speech accuracy.
- **QR scan cannot reach a local URL:** open the verification link in the current browser or run the demo on a host reachable by the scanning device.

The demo is scripted product evidence, not a substitute for recorded-audio benchmarks, accessibility testing, or classroom validation.
