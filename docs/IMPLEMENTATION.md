# Implementation notes and roadmap

## What is built

- Backend: parser, SymPy verifier, session workflow, deterministic feedback (en/ta/hi), SQLite storage, JSON and HTML reports, teacher endpoints, pluggable ASR adapters.
- Frontend: student Home, problem picker, active solving workspace with all states, My work, report view, Settings and accessibility, teacher overview, submissions, error patterns and submission detail with inspector.
- Packaging: multi-stage Dockerfiles (`meikanakku-backend`, `meikanakku-frontend`), Compose orchestration with healthchecks and read-only rootfs hardening, unprivileged Nginx proxy, `.dockerignore` files, `.env.example`, `Makefile`, and [docs/DOCKER.md](DOCKER.md).

## Verified in the build session

- 28 backend tests and 4 frontend tests pass; the frontend type-checks and builds.
- The app was run against the backend and screenshotted at 1440, 820 and 390px; no horizontal overflow on the main routes.

## Not verified

- Real Tamil/Hindi speech recognition (needs your recordings and model downloads). `IndicConformerEngine` loading code follows the published model-card pattern but has not been run here; adjust it to the checkpoint you choose.
- Docker image builds and live Compose startup (`docker compose config` was validated, while live `docker build` / `docker compose up` were not executed in environments without Docker daemon socket access).
- Real screen readers.
- Speech synthesis voices for Tamil/Hindi on target devices.

## Roadmap

1. Build the real 40-200 utterance evaluation dataset and report accuracy per language.
2. Run IndicConformer, Whisper and Vosk against the benchmark, then verify the exact selected checkpoints.
3. Add real streaming/Silero VAD if the target deployment has continuous audio support.
4. Validate NVDA, JAWS, VoiceOver and TalkBack with visually impaired students and teachers.
5. Complete teacher/student accounts, class rosters and deployment-grade consent/retention controls.
6. Extend SymPy-backed support beyond linear equations after parser coverage is tested.
7. Add local ASR and offline TTS for a precisely defined offline subset.

## Implemented upgrade work

- Operation-plus-result utterances are parsed and verified; mismatches return `claim_mismatch` separately.
- The lexicon includes documented Tanglish/Tamil pronunciation variants and ASR mishearings.
- Distribution and bracket-drop misconception categories are available.
- Reports include an immutable raw-transcript trail and a SHA-256 hash chain; `REPORT_SIGNING_SECRET` enables HMAC-SHA256 signing.
- CSV export and JSON/printable HTML/PDF exports are available.
- A PWA manifest and cached-shell service worker are included. API submissions remain network-dependent until server/offline submission support is deployed.

## Mapping to the design recommendation

| Recommendation | Where |
|---|---|
| Listening Studio | `Solve.tsx`, `VoiceDock.tsx`: one workspace, state-driven, sticky mic |
| Voice Journey confirmation | `ConfirmCard`: heard vs understood side by side |
| Reasoning Canvas | `ReasoningCanvas.tsx`: timeline + inspector for review and teachers |
| Sage & Ink | `index.css`, `tailwind.config.js`, `docs/DESIGN_SYSTEM.md` |
