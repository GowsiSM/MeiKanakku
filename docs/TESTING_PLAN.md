# Testing plan

## Automated checks

| Suite | Command | Coverage |
|---|---|---|
| Backend parser/verifier/API | `python -m pytest backend\tests -q` | Multilingual parsing, equivalence and error categories, session flow, corrections, reports, API protections |
| Frontend unit tests | `cd frontend && npm test` | Language mapping and screen-reader math strings |
| Type check + production build | `cd frontend && npm run build` | TypeScript and Vite production output |
| Browser E2E + axe | `cd frontend && npm run test:e2e` | Demo recovery/report QR, saved-audio fallback, offline replay; axe scan on the report page |

Install Playwright's browser once with `cd frontend && npx playwright install chromium`.

## Synthetic parser smoke test

```powershell
python backend\benchmarks\run_transcript_smoke.py
```

The generated corpus contains 106 typed fixtures per language. Its current 100% parse result is only a parser smoke test. These generated examples are not 106 diverse human-authored utterances, audio clips, WER, or evidence of real-world ASR quality.

## Recorded-audio evaluation (not yet run)

Dataset recording is disabled by default. Set `DATASET_RECORDING_ENABLED=true` only for an explicitly consented collection. The UI notice is not a legal review; confirm applicable child-data requirements before collecting any participant audio.

The `/dataset` page collects prompted clips with language, pseudonymous speaker ID, consent confirmation and participant-selected quiet/noisy condition. Teachers can export a ZIP containing labels and audio. Audio is stored on the app server for up to 30 days, then deleted with linked metadata. Obtain explicit participant or parent/guardian consent before collection; do not upload identifiable or non-consented voices.

After recordings are available:

1. Install ffmpeg and the optional model requirements; configure and record the exact ASR engine/checkpoint.
2. Export the dataset from the teacher workspace.
3. Run `python backend\benchmarks\run_audio_benchmark.py <dataset.zip> --engine whisper` (also run `--engine indic` and `--engine vosk` when configured).
4. Report speaker count, clip count, WER and expression parse accuracy separately for every language and condition. The quiet/noisy label is self-reported and does not measure sound pressure.
5. Review the corpus and output for consent, duplicate speakers, transcription quality, and utterance diversity. The benchmark runner has not yet been validated against real recordings.

Do not publish synthetic fixture scores as measured audio accuracy. Keep any published results per-language and distinguish measured audio, typed-only fixtures, and untested claims.

The browser ASR path requests up to three Web Speech API alternatives when a target browser provides them. For an existing equation, the app may prefer a parseable alternative only when it is a mathematically verified next step; the confirmation card discloses this selection. The server ASR path currently supplies one transcript, so it does not receive this candidate-repair behavior.

## Manual UI and deployment tests

| Area | Check |
|---|---|
| Voice | Deny microphone permission; typed and saved-audio fallback work; stop/cancel; Space/Esc/Y/N |
| Confirmation | Reject a read-back, correct it, then confirm raw and correction transcripts remain distinct in the report |
| Invalid step | "x equals six" after `2x = 6` gives gentle feedback, leaves the chain unchanged, and appears as the first incorrect step |
| Offline | Queue mutations offline; reconnect; verify duplicate idempotency and that a failed request retains remaining items |
| Responsive | 390px, 820px, 1440px: no horizontal scroll, mic dock reachable, bottom nav hidden while solving |
| Languages | Switch among all four; check Tamil and Hindi text rendering |
| Accessibility | Follow [ACCESSIBILITY.md](ACCESSIBILITY.md); axe currently scans only the report E2E page |
| Teacher | Wrong PIN rejected; detail view keeps raw, confirmed, interpreted and verification records separate |
| Devices | Test low-end Android and actual screen readers; record findings rather than inferring them from axe |

## Browser support caveat

The Web Speech API is available in Chromium browsers and Safari, not Firefox. Tamil recognition quality through it varies by browser and is unmeasured. Server ASR and saved-audio transcription require internet, ffmpeg/model configuration as applicable, and have not yet been benchmarked on real recordings.
