# Architecture

```
Browser (React/TS/Tailwind)                 FastAPI backend                       Engines
-------------------------                   ---------------                       -------
mic ──Web Speech API ── text+conf ─┐
mic ──MediaRecorder ── audio ──────┼─► /api/transcribe ──► asr.py ──► Whisper | IndicConformer | mock
typed text ────────────────────────┤
                                   └─► /api/sessions/{id}/utterance
                                          parser.py   (lexicon.py → tokens → equation | operation)
                                          service.py  (pending step, read-back text via feedback.py)
 ConfirmCard ◄── read-back ◄──────────────┘
 yes/no (voice, button, Y/N) ──► /confirm
                                          verifier.py (SymPy solution-set equivalence, error class)
 Timeline / Canvas ◄── verified|invalid|warning + hint
 Report / Teacher ◄── report.py (JSON, print-ready HTML) ◄── SQLite (db.py)
```

## The workflow: Listen → Understand → Confirm → Verify → Learn

1. **Listen.** `useVoice` records through the Web Speech API or MediaRecorder. A Web Audio analyser drives the waveform.
2. **Understand.** `POST /utterance` stores the raw transcript, then `parse_utterance` normalises Tamil, Tanglish, English and Hindi words into one token stream and builds either an *equation* ("two x plus four equals ten") or an *operation* ("subtract four from both sides"). Operations are applied by SymPy to the last verified equation, so the student never has to say the result.
3. **Confirm.** The step is stored as `pending` and the read-back is returned (and spoken). Nothing is verified until the student says yes. "No" supersedes the step; the next utterance becomes a correction linked by `replaces_id`.
4. **Verify.** `check_step` compares solution sets with `sympy.solveset`. Outcomes: `verified`, `invalid` (with category) or `warning` (same equation, or a return to an earlier step). Only `verified` steps extend the solution chain.
5. **Learn.** The first invalid step, error category and deterministic hint are stored; teachers see them in the Reasoning Canvas and Insights.

## Recording and feedback data

- The dataset recorder fetches curated prompts and uploads audio only after an explicit consent confirmation. The server derives prompt labels from its corpus, stores audio plus linked metadata for 30 days, and removes expired files/rows hourly. Teacher-PIN-protected ZIP export and single-recording deletion support evaluation workflows. Quiet/noisy is a participant-reported condition.
- Saved-audio transcription for solving is a separate transient endpoint; accepted audio is sent to the configured server ASR engine and is not placed in the dataset store. It still needs a network connection.
- Rejected read-back corrections are opt-in and local to the browser. Corrections expire after 30 days, may be exported or cleared, and repeated pairs only suggest human review. They do not automatically update the parser.
- Offline session mutations are stored in browser local storage for at most seven days and replayed in order with idempotency keys. Clear them before sharing a device. Session creation and transcription still require a connection.

## Records that are never merged

| Column | Meaning | Mutable? |
|---|---|---|
| `raw_transcript` | exactly what ASR returned | never |
| `correction_transcript` | what the student said to replace a rejected reading | set once |
| `confirmed_transcript` | the transcript the student approved | set once, on confirm |
| `expr_sym` / `expr_display` | parsed mathematical interpretation | set once |

Undo and "no" only change `state`/`in_chain`; rows are never deleted or rewritten, so the report is an audit log.

## Parser design

`lexicon.py` is data only: number words, operator words, variable names, fillers, yes/no words. Adding a language means adding words, not code. Features:

- Number words up to 199 incl. compounds (`twenty five`).
- `irandu pakkamum` (both sides) is detected before "irandu" is read as the number 2.
- Brackets ("open ... close"), squared/cubed, implicit multiplication (`two x` → `2*x`).
- RapidFuzz corrects near-miss English words (score ≥ 82), but every correction is recorded in `uncertain` and forces the confirmation card to show a warning.
- Unknown words are kept in `unknown_tokens`, never dropped silently.
- Ambiguity flags: `assumed_both_sides`, `adjacent_numbers`, `ambiguous_operation`, `low_asr_confidence`.

## Verifier design

- Input is validated against `[0-9a-z+-*/().= ]` and single-letter variables before reaching SymPy (no `eval` of arbitrary text).
- Equivalence = equal solution sets over the reals (single variable); for multi-variable equations, the difference must be a non-zero constant multiple.
- Error classification: `one_side_only` (one side unchanged), `sign_error` (solution negated), `arithmetic_error`, `not_equivalent`, `unparseable`.
- Hints are fixed strings in `feedback.py` (en/ta/hi). No LLM generates mathematical explanations.

## ASR integration

`asr.py` defines an `Engine` protocol. Selected by `ASR_ENGINE`: `mock`, `whisper`, `auto` (English → Whisper; Tamil/Tanglish/Hindi → IndicConformer). Models are imported lazily; if missing, the API returns 501 and the UI keeps the typed fallback. Browser mode needs no backend models.

## API summary

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/problems` | practice problems with example phrases in 4 languages |
| POST | `/api/parse` | stateless parser preview |
| POST | `/api/transcribe` | audio → text |
| GET | `/api/dataset/prompts/{language}` | prompted recording tasks |
| POST | `/api/dataset/recordings` | consent-confirmed evaluation audio |
| GET | `/api/teacher/dataset-recordings.zip` | teacher-PIN-protected audio and labels export |
| DELETE | `/api/teacher/dataset-recordings/{recording_id}` | delete a recording and metadata |
| POST | `/api/sessions` | start session (optionally with a problem) |
| GET | `/api/sessions/{id}` | full state |
| POST | `/api/sessions/{id}/utterance` | submit transcript |
| POST | `/api/sessions/{id}/confirm` | `{decision}` or `{spoken}` |
| POST | `/api/sessions/{id}/undo` / `/submit` | undo last verified step / finish |
| GET | `/api/sessions/{id}/report`, `/report.html`, `/report.csv` | JSON / printable / CSV report |
| GET | `/api/sessions/{id}/verify` | verify a sealed report using its capability token |
| GET | `/api/teacher/submissions`, `/{id}`, `/insights` | teacher workspace (`X-Teacher-Pin`) |

## Container deployment

For production/classroom packaging, the frontend and backend run as separate, non-root, read-only containers (`meikanakku-frontend` and `meikanakku-backend`) orchestrated via `docker-compose.yml` with Nginx proxying `/api/` over an isolated bridge network. See [docs/DOCKER.md](DOCKER.md).

## Known limits

- Teacher access is a shared PIN, not accounts (matches the MVP boundary "no institutional management").
- Student identity is a typed name. Anyone can read a session whose id they know.
- Linear equations, brackets and simple powers only. Division by a variable and inequalities are rejected as unparseable.
- Student *claims* ("x equals six") are checked, but operations spoken by the student ("subtract four") are applied by the app, so those cannot be wrong. Invalid steps arise when the student states a result.
- Rate limiting is process-local; use a shared gateway limiter in multi-worker deployments.
- The report capability token protects verification, not general report/session access. Do not treat opaque session IDs as authorization.
- There are no real speech evaluation results, independently reviewed privacy policy, deployed identity provider, or device/assistive-technology validation results yet.
