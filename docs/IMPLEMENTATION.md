# Implementation notes and roadmap

## What is built

- Backend: parser, SymPy verifier, session workflow, deterministic feedback (en/ta/hi), SQLite storage, JSON and HTML reports, teacher endpoints, pluggable ASR adapters.
- Frontend: student Home, problem picker, active solving workspace with all states, My work, report view, Settings and accessibility, teacher overview, submissions, error patterns and submission detail with inspector.
- Packaging: multi-stage Dockerfiles (`meikanakku-backend`, `meikanakku-frontend`), Compose orchestration with healthchecks and read-only rootfs hardening, unprivileged Nginx proxy, `.dockerignore` files, `.env.example`, `Makefile`, and [docs/DOCKER.md](DOCKER.md).

## Verified in the build session

- 41 backend tests and 4 frontend tests pass; the frontend type-checks and builds.
- The app was run against the backend and screenshotted at 1440, 820 and 390px; no horizontal overflow on the main routes.
- The synthetic transcript parser smoke test passes 4/4 fixtures for English, Hindi, Tamil and Tanglish. Run it with `python backend/benchmarks/run_transcript_smoke.py`.

## Not verified

- Real Tamil/Tanglish/Hindi speech-recognition accuracy. The smoke fixtures are typed examples, not recordings; their 100% parse rate is not ASR accuracy, WER, or evidence of real-world performance. A 40-200 utterance, speaker-diverse audio set and model evaluation are still required.
- `IndicConformerEngine` loading code follows the published model-card pattern but has not been run here; adjust it to the checkpoint you choose.
- Docker image builds and live Compose startup (`docker compose config` was validated, while live `docker build` / `docker compose up` were not executed in environments without Docker daemon socket access).
- Real screen readers, low-end Android hardware, Lighthouse scoring, and Tamil/Devanagari clipping at 175% zoom.
- Speech synthesis voices for Tamil/Hindi on target devices.
- A scheduled weekly digest delivery. The teacher dashboard currently generates its rule-based last-seven-days digest when opened.

## Roadmap

1. Build the real 40-200 utterance evaluation dataset and report accuracy per language.
2. Run IndicConformer, Whisper and Vosk against the benchmark, then verify the exact selected checkpoints.
3. Replace the client-side energy-based silence stop with a validated Silero VAD/streaming deployment if continuous server audio is required. Browser speech interim text is available; server recognition is still batch-based.
4. Validate NVDA, JAWS, VoiceOver and TalkBack with visually impaired students and teachers.
5. Complete teacher/student accounts, class rosters and deployment-grade consent/retention controls.
6. Extend SymPy-backed support beyond linear equations after parser coverage is tested.
7. Add a locally packaged ASR model and offline TTS for a precisely defined offline subset.
8. Add teacher/student accounts, class rosters, consent and explicit child-data retention controls before classroom deployment.
9. Expand the verifier and tested parser grammar for inequalities and simultaneous equations; currently these are unsupported.

## Implemented upgrade work

- Operation-plus-result utterances are parsed and verified; mismatches return `claim_mismatch` separately.
- The lexicon includes documented Tanglish/Tamil pronunciation variants and ASR mishearings.
- Distribution and bracket-drop misconception categories are available.
- The solving view shows language-labelled word-to-token chips, uncertain recognition, a balance-scale view, and an animated term-sign explanation. The home screen has a five-stage journey map; shared UI motion respects `prefers-reduced-motion`.
- Browser recognition requests up to three hypotheses, grammar/context scoring selects one and asks a focused digit question when numeric alternatives remain ambiguous.
- Reports are sealed at submission. The verification route recomputes the SHA-256 chain against the saved head; `REPORT_SIGNING_SECRET` adds HMAC-SHA256 verification. QR codes link to this verification route. Hash-only seals are not signed attestations.
- The accessible timeline has a keyboard-operable step scrubber and read-aloud text replay. Eyes-closed mode dims the screen, keeps spoken feedback enabled, and can play listening/result cues.
- Mistake-based practice creates three deterministic exercises whose steps and answers are checked with SymPy. The teacher view includes a rule-based seven-day digest and marks consecutive invalid attempts for review.
- Mutating actions on an existing session can be queued in browser local storage while the browser reports offline, then replayed serially on reconnection. These entries contain transcript text; do not use this prototype with real child data until privacy/retention requirements are defined. Session creation and server ASR still require connectivity.
- CSV export and JSON/printable HTML/PDF exports are available.
- KaTeX typesets supported equation display with a spoken-friendly accessible label. Loading, error and empty states are present across data-backed screens.
- A PWA manifest and cached-shell service worker are included. The CI parser workflow runs synthetic text fixtures only; it deliberately does not publish an ASR accuracy badge from non-audio data.

## Mapping to the design recommendation

| Recommendation | Where |
|---|---|
| Listening Studio | `Solve.tsx`, `VoiceDock.tsx`: one workspace, state-driven, sticky mic |
| Voice Journey confirmation | `ConfirmCard`: heard vs understood side by side |
| Reasoning Canvas | `ReasoningCanvas.tsx`: timeline + inspector for review and teachers |
| Sage & Ink | `index.css`, `tailwind.config.js`, `docs/DESIGN_SYSTEM.md` |
