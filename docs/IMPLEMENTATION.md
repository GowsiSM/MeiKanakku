# Implementation notes and roadmap

## What is built

- Backend: multilingual parser, SymPy verifier, session workflow, deterministic feedback, SQLite persistence, opt-in consented dataset recording, pluggable ASR adapters, and JSON/HTML/CSV teacher reports.
- Frontend: student solving and confirmation flow, saved-audio transcription fallback, typed fallback, session replay, settings, recognition-correction controls, dataset recorder, and teacher dashboard.
- Verification and learning: report hash chain/HMAC, QR-linked tamper check, mistake-based checked practice, first-error routing, and rule-based weekly digest.
- Packaging: Docker/Compose, PWA shell caching, offline mutation queue, demo database seeder, and `make demo`.

## Verified in the current worktree

- `python -m pytest backend\tests -q`: 49 backend tests pass.
- `cd frontend && npm test`: 4 frontend unit tests pass; Vitest is scoped to `src` so Playwright tests remain isolated.
- `cd frontend && npm run build`: TypeScript and Vite production build pass. Vite reports a ~514 kB JavaScript chunk warning.
- `cd frontend && npm run test:e2e`: 5 Playwright tests pass, covering the demo/report/QR flow, saved-audio fallback with a mocked ASR response, math-aware alternative disclosure, disabled-by-default dataset recording, and offline replay after a mid-queue failure. The report flow runs axe on that page only.
- `python backend\benchmarks\run_transcript_smoke.py`: 106/106 generated typed fixtures pass in each of English, Hindi, Tamil and Tanglish. This is synthetic parser coverage, not ASR accuracy.
- Browser ASR alternatives now prefer candidates that produce a parseable, SymPy-verified next step; the heard-versus-understood confirmation discloses this selection. Unit/API coverage includes an incorrect leading candidate and a no-valid-candidate fallback.
- Dataset recording defaults off in the API and UI; it requires `DATASET_RECORDING_ENABLED=true` as well as the existing per-upload consent confirmation. Compose configuration validates without a `.env` or teacher PIN.
- The demo seeder was run twice against a temporary database; the second run correctly left the already-seeded database unchanged.

## Evidence limits and deployment blockers

- No real Tamil/Tanglish/Hindi recordings have been collected or evaluated. The generated typed fixtures are not a speaker-diverse, human-authored benchmark and their 100% parse result is not speech accuracy.
- No recorded-set ablation has been run for math-aware ASR repair; the browser provides up to three alternatives only when supported, while server ASR still returns one transcript.
- The audio benchmark runner supports Whisper, IndicConformer and Vosk, but the selected model checkpoints and full evaluation pipeline have not been validated on participant recordings.
- The quiet/noisy condition is participant-reported, not measured sound pressure. Do not claim a measured noisy-room result until one is collected.
- Real screen-reader testing (NVDA, VoiceOver, TalkBack), low-end Android testing, Lighthouse scoring, and Tamil/Devanagari clipping at 175% remain external checks.
- Teacher authentication is a shared PIN; student identity is a typed name. There are no accounts, class rosters, or logout lifecycle. Replace this with a selected identity provider before deployment.
- The recording flow requires explicit participant or parent/guardian consent, but this prototype's wording is not a legal review. Confirm applicable child-data requirements before collecting classroom audio.
- Docker configuration validation passes without a `.env`, but live image builds/Compose could not run because Docker Desktop's Linux engine is unavailable here. A clean-clone launch was not run.

## Implemented trust and safety controls

- Dataset audio collection is disabled by default; when explicitly enabled, audio is stored on the app server for up to 30 days. An hourly cleanup removes expired audio and linked metadata; teachers can export a ZIP or delete an individual recording.
- Rejected-reading corrections are opt-in, local-only, and expire after 30 days. Repeated pairs are human-review suggestions, not automatic lexicon updates or a measured improvement chart.
- The offline mutation queue stores transcript text in browser local storage for up to seven days. It can be manually cleared; it is not tied to logout because there is no account/logout flow. Session creation and ASR still need connectivity.
- Saved audio for solving is transiently sent to server ASR and is not retained by that endpoint; it still needs internet and an available server ASR engine.
- Report-verification tokens protect the verification endpoint, not general report/session access. Rate limiting is process-local. Do not treat opaque session IDs as authorization.
- The demo seeder refuses to modify non-empty databases. Demo PIN/signing-secret defaults are for local demonstration only.

## Implemented feature work

- Operation-plus-result parsing, `claim_mismatch`, distribution and bracket-drop error categories, Tanglish/Tamil variants, and ambiguous-digit clarification.
- Balance-scale explanation, word-to-token chips, animated term-sign explanation, five-stage journey-map home, reduced-motion support, eyes-closed settings, spoken hints, and optional rule-based justification.
- Hash-chained reports with optional HMAC signing, QR tamper-check routes, CSV/JSON/printable exports, teacher session replay, and text-only teacher comments.
- Mistake-based practice with SymPy-checked answers, consecutive-error review routing, and a rule-based seven-day teacher digest generated when the dashboard is opened.
- A PWA manifest/cached shell and ordered offline mutation replay with idempotency keys. Offline ASR/TTS are not implemented.
- Opt-in dataset recording/export, math-aware browser transcript alternative selection, and synthetic parser smoke evaluation. The CI workflow intentionally does not publish an ASR accuracy badge from synthetic text.

## Next steps

1. Collect a speaker-diverse, explicitly consented audio dataset; run Whisper, IndicConformer and Vosk; publish WER and parse accuracy per language and condition.
2. Measure low-end Android performance, test NVDA/VoiceOver/TalkBack with users, and document results; run Lighthouse and 175% Tamil/Devanagari checks.
3. Select and integrate a teacher/student identity provider, class rosters, logout cleanup and legally reviewed child-data governance before classroom deployment.
4. Complete GitHub description/topics/release/tag housekeeping when authorized; the screenshot is added locally in the working tree, but no repository settings, commits, or tags were changed.
5. Validate streaming/VAD and offline ASR/TTS only for a defined deployment and offline subset.
6. Expand the tested parser/verifier grammar for fractions, inequalities and simultaneous equations.

## Mapping to the design recommendation

| Recommendation | Where |
|---|---|
| Listening Studio | `Solve.tsx`, `VoiceDock.tsx`: one workspace, state-driven, sticky mic |
| Voice Journey confirmation | `ConfirmCard`: heard vs understood side by side |
| Reasoning Canvas | `ReasoningCanvas.tsx`: timeline + inspector for review and teachers |
| Sage & Ink | `index.css`, `tailwind.config.js`, `docs/DESIGN_SYSTEM.md` |
