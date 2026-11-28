# Testing plan

## Automated (included)

| Suite | Command | Covers |
|---|---|---|
| `backend/tests/test_parser.py` | `cd backend && python -m pytest` | all four languages → same equation, compounds, brackets, Tamil "both sides", Hindi operations, ambiguity flags, unknown words, yes/no |
| `backend/tests/test_verifier.py` | same | valid/invalid steps, error classes, no-progress, revisit, unparseable |
| `backend/tests/test_api.py` | same | full session with an invalid step and a report, correction keeps raw immutable, unclear confirmation, undo, mock-ASR upload, teacher PIN |
| `frontend/src/lib/i18n.test.ts` | `cd frontend && npm test` | language mapping, screen-reader math strings |
| Type check + build | `npm run build` | all TSX |

## Evaluation harness you still need to run (project plan, Phase 1)

The brief requires at least 40 recorded utterances and says to report actual results. Nothing has been measured here: the mock engine does not exercise real speech.

1. Record 40+ utterances: 10 per language (Tamil, Tanglish, English, Hindi), quiet and noisy, several speakers.
2. Save as `eval/audio/*.wav` with `eval/labels.csv` (`file,language,reference_text,expected_expression`).
3. For each file call `/api/transcribe`, then `/api/parse`, and compute:
   - word error rate against `reference_text`
   - number and operator accuracy
   - expression parse accuracy (`expression_sym` equals expected)
   - confirmation success (how often the first read-back is accepted)
   - end-to-end completion of the demo scenario
4. Report per language, never pooled.

## Manual UI tests

| Area | Check |
|---|---|
| Voice | mic permission denied → message + typed fallback works; stop and cancel; Space/Esc/Y/N |
| Confirmation | say "no", then a corrected sentence → raw transcripts of both appear in the report |
| Invalid step | "x equals six" after `2x = 6` → gentle feedback, chain unchanged, appears as first incorrect step |
| Responsive | 390px, 820px, 1440px: no horizontal scroll, mic dock reachable, bottom nav hidden while solving |
| Languages | switch among all four; Tamil and Hindi text render with correct fonts |
| Accessibility | script in `ACCESSIBILITY.md` |
| Teacher | wrong PIN rejected; detail view shows raw, confirmed, interpreted and verification separately |

## Browser support caveat

The Web Speech API is available in Chromium browsers and Safari, not Firefox. Tamil recognition quality through it varies by browser and is unmeasured. Use server mode with IndicConformer for the evaluation.
