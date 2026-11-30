# மெய்க்கணக்கு · MeiKanakku

A voice-first mathematical reasoning verifier for Indian classrooms. Students speak solution steps in Tamil, Tanglish, English or Hindi; the app reads back what it understood, verifies each step with SymPy, finds the first invalid step, speaks explanations back in the student's language via Sarvam AI, and produces a teacher-ready report.

**Listen → Understand → Confirm → Verify → Speak & Learn.**

- Design decision: [docs/DESIGN_DECISION.md](docs/DESIGN_DECISION.md) (Listening Studio + Voice Journey for students, Reasoning Canvas for teachers)
- Design system: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Demo script (2 min): [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- Pitch outline (5 slides): [docs/PITCH.md](docs/PITCH.md)
- Docker & Compose: [docs/DOCKER.md](docs/DOCKER.md)
- Accessibility: [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)
- Testing plan: [docs/TESTING_PLAN.md](docs/TESTING_PLAN.md)
- Status and roadmap: [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md)

## Layout

```
backend/    FastAPI, parser, SymPy verifier, SQLite, Sarvam client, ASR adapters, tests
frontend/   React + TypeScript + Tailwind (Vite) + Playwright e2e
scripts/    prewarm_sarvam.py (pre-caches demo audio in SQLite)
docs/       design, architecture, demo script, pitch, accessibility, testing
docker-compose.yml  .env.example  Makefile
```

## Run locally

Requires Python 3.11+ and Node 20+.

```bash
cp .env.example .env

# terminal 1: backend  (http://localhost:8000, docs at /docs)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
set -a; source ../.env; set +a
uvicorn app.main:app --reload --port 8000

# terminal 2: frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Start speaking, or press "Type instead" if the browser has no speech recognition. Teacher workspace: http://localhost:5173/#/teacher (PIN from `TEACHER_PIN`, default `2468` in `.env.example`).

### Try the demo scenario

1. Home → Start speaking → choose "Two-step equation" (`2x + 4 = 10`).
2. Say or type: "subtract four from both sides" → confirm → `2x = 6` verified (spoken in Tamil/Hindi/English).
3. Say "x equals six" → confirm → gentle "not equivalent" feedback spoken aloud in Tamil with translated text below; the chain stays at `2x = 6`.
4. Say "x equals three" → verified, solved (spoken praise). Finish and open the report; the teacher view shows the first incorrect step with its raw transcript.

## Sarvam integration

Closes the voice loop so Tamil, Tanglish, Hindi, and English learners both **speak** steps and **hear** explanations in their own language:

```
Student speaks (Tamil / Tanglish / Hindi / English)
  ├── MediaRecorder ──► POST /api/transcribe ──► Sarvam Saaras v4 (mode=codemix)
  └── Web Speech / Typed ──────────────────────┐
                                               ▼
                        parser.py + ConfirmCard + SymPy verifier (unchanged)
                                               │
                                               ▼
                        Deterministic English hint (feedback.py)
                                               │
                                               ▼
                        POST /api/feedback-audio
                          ├── Check SQLite feedback_audio_cache
                          ├── Protect math tokens ({{EQ1}}) ──► Sarvam-Translate (sarvam-translate:v1)
                          └── Restore math tokens ──► Sarvam Bulbul v3 TTS (24 kHz WAV)
                                               │
                                               ▼
                        Frontend auto-plays audio + shows translated text + "Play explanation" button
```

### Environment variables

Set in `.env` (see `.env.example`):

- `SARVAM_API_KEY=` — API subscription key (never committed). If unset, verification still works and `/api/feedback-audio` degrades gracefully to on-screen text + browser `speechSynthesis`.
- `ASR_ENGINE=sarvam` — enables `SarvamEngine` for server audio uploads (or keep `mock` / `browser`).
- `SARVAM_STT_MODEL=saaras:v4` — Saaras speech-to-text model (`codemix` mode for `ta`, `ta-en`, `hi`).
- `SARVAM_TRANSLATE_MODEL=sarvam-translate:v1` — 22-language translation model (`en-IN` → `ta-IN` / `hi-IN`).
- `SARVAM_TTS_MODEL=bulbul:v3` and `SARVAM_TTS_SPEAKER=shubh` — Bulbul TTS at 24 kHz WAV.

### Run the Sarvam voice loop demo

1. Add `SARVAM_API_KEY=...` and `ASR_ENGINE=sarvam` to `.env`.
2. In Settings, keep **Spoken feedback** on, choose your language (`Tanglish` or `தமிழ்`), and switch **Speech recognition** to **Server models** (or use browser mic / typed input).
3. Follow [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) on `2x + 4 = 10`.

### Pre-warm demo audio

To cache all demo scenario hints in Tamil and Hindi inside SQLite before recording or presenting (so playback is instant and resilient to network drops):

```bash
set -a; source .env; set +a
python scripts/prewarm_sarvam.py
# or inspect phrases without calling the API:
python scripts/prewarm_sarvam.py --dry-run
```

## Docker

The app ships as two hardened, multi-stage images orchestrated by [docker-compose.yml](docker-compose.yml):

- `meikanakku-backend` (`backend/Dockerfile`): `python:3.12-slim` non-root (`10001`), isolated `/opt/venv`, precompiled bytecode, read-only rootfs, `/api/health` check, single-worker Uvicorn with SQLite persisted to `gv-data`.
- `meikanakku-frontend` (`frontend/Dockerfile`): `node:22-alpine` build → unprivileged `nginx:1.27-alpine` (`101`, port `8080`), read-only rootfs, gzip + asset caching, proxying `/api/` to `backend:8000` after `backend` reports healthy.

```bash
cp .env.example .env                    # optional; compose has working defaults
docker compose up -d --build            # app at http://localhost:8080 (or: make docker-up)
WITH_ASR=1 ASR_ENGINE=whisper docker compose up -d --build  # adds CPU PyTorch + Whisper + IndicConformer + ffmpeg
```

See [docs/DOCKER.md](docs/DOCKER.md) for standalone image builds, security hardening, volume backups, and all configuration variables. `docker compose config` passes; live `docker build` / `docker compose up` requires Docker daemon socket access.

## Speech recognition modes

| Mode | How | Needs |
|---|---|---|
| Browser (default) | Web Speech API in Chromium/Safari | internet, a supporting browser |
| Server (`sarvam`) | MediaRecorder → `/api/transcribe` → Saaras v4 | `SARVAM_API_KEY` |
| Server (`whisper` / `indic` / `auto`) | MediaRecorder → `/api/transcribe` → local models | `requirements-asr.txt`, model downloads |

Switch in Settings. `ASR_ENGINE=mock` returns fixed text for demos. See `.env.example`.

## Tests

```bash
cd backend && python -m pytest -q      # 37 tests (parser, verifier, API, mocked Sarvam)
cd frontend && npm test && npm run build
cd frontend && npm run test:e2e        # Playwright e2e with mocked /api/feedback-audio
```

## Honest status

| Area | Evidence | Notes |
|---|---|---|
| Language pipeline (lexicon, parser, verifier, workflow, report) | 30 automated pytest unit/API tests + 4 Vitest tests | Tested; linear equations, brackets, and simple powers only |
| Sarvam STT/translate/TTS integration | automated tests with mocked API plus a manual run with a real key | Integration works; Tamil translation and voice quality not evaluated by native-speaker teachers |
| Real Tamil/Tanglish/Hindi speech recognition | Not measured | Run the evaluation in `docs/TESTING_PLAN.md` before making WER or accuracy claims |
| Auth & privacy model | Prototype | Shared `TEACHER_PIN` and typed student names; student audio is never persisted on disk or in SQLite |
