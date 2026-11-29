# மெய்க்கணக்கு · MeiKanakku

A voice-first mathematical reasoning verifier for students who find mathematical symbols difficult to type, including blind and low-vision learners. The initial setting is multilingual Indian classrooms: students can explain solution steps in Tamil, Tanglish, English or Hindi; the app reads back what it understood, verifies each step with SymPy, finds the first invalid step, and produces a teacher-ready report. The product has not yet been tested with blind or low-vision students.

**Listen → Understand → Confirm → Verify → Learn.**

**Why speak instead of type?** Students can explain their reasoning aloud in the language they use, and MeiKanakku checks each step rather than only returning an answer.

![MeiKanakku home screen](docs/images/meikanakku-home.png)

License: [MIT](LICENSE).

- Design decision: [docs/DESIGN_DECISION.md](docs/DESIGN_DECISION.md) (Listening Studio + Voice Journey for students, Reasoning Canvas for teachers)
- Design system: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Docker & Compose: [docs/DOCKER.md](docs/DOCKER.md)
- Accessibility: [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)
- Testing plan: [docs/TESTING_PLAN.md](docs/TESTING_PLAN.md)
- Status and roadmap: [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md)
- Three-minute demo: [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- Project pitch: [docs/PITCH.md](docs/PITCH.md)

## Layout

```
backend/    FastAPI, parser, SymPy verifier, SQLite, ASR adapters, tests
frontend/   React + TypeScript + Tailwind (Vite)
docs/       design, architecture, accessibility, testing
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

Open http://localhost:5173. Start speaking, or press "Type instead" if the browser has no speech recognition. Teacher workspace: http://localhost:5173/#/teacher (set `TEACHER_PIN` in `.env` to enable it; without a PIN, teacher APIs stay disabled. This remains a shared-PIN prototype).

### Try the demo scenario

1. Home → Start speaking → choose "Two-step equation" (`2x + 4 = 10`).
2. Say or type: "subtract four from both sides" → confirm → `2x = 6` verified.
3. Say "x equals six" → confirm → gentle "not equivalent" feedback; the chain stays at `2x = 6`.
4. Say "x equals three" → verified, solved. Finish and open the report; the teacher view shows the first incorrect step with its raw transcript.

## Docker

The app ships as two hardened, multi-stage images orchestrated by [docker-compose.yml](docker-compose.yml):

- `meikanakku-backend` (`backend/Dockerfile`): `python:3.12-slim` non-root (`10001`), isolated `/opt/venv`, precompiled bytecode, read-only rootfs, `/api/health` check, single-worker Uvicorn with SQLite persisted to `gv-data`.
- `meikanakku-frontend` (`frontend/Dockerfile`): `node:22-alpine` build → unprivileged `nginx:1.27-alpine` (`101`, port `8080`), read-only rootfs, gzip + asset caching, proxying `/api/` to `backend:8000` after `backend` reports healthy.

```bash
# Optional: copy .env.example and set TEACHER_PIN to enable teacher APIs.
docker compose up -d --build            # app at http://localhost:8080 (or: make docker-up)
WITH_ASR=1 ASR_ENGINE=whisper docker compose up -d --build  # adds CPU PyTorch + Whisper + IndicConformer + ffmpeg
```

The default app starts without secret keys; teacher APIs are unavailable until `TEACHER_PIN` is configured. Dataset recording is off unless `DATASET_RECORDING_ENABLED=true` is explicitly set. See [docs/DOCKER.md](docs/DOCKER.md) for standalone image builds, security hardening, volume backups, and all configuration variables. `docker compose config` passes; a live build/run requires an available Docker daemon.

## Speech recognition modes

| Mode | How | Needs |
|---|---|---|
| Browser (default) | Web Speech API in Chromium/Safari | internet, a supporting browser |
| Server | MediaRecorder → `/api/transcribe` → `ASR_ENGINE` | `requirements-asr.txt`, model downloads |

Switch in Settings. Browser ASR alternatives are checked against the prior equation when available; the confirmation card explains when a math-valid alternative was selected. Server ASR currently returns a single transcript. `ASR_ENGINE=mock` returns fixed text for demos. See `.env.example`.

## Dataset recording

Speech dataset recording is disabled by default. To enable it, explicitly set `DATASET_RECORDING_ENABLED=true`; each upload still requires participant or parent/guardian consent, and recordings are deleted after 30 days. The consent notice is a prototype, not a legal review. Do not collect child audio until applicable requirements and consent wording have been reviewed.

## Tests

```bash
python -m pytest backend\tests -q
cd frontend
npm test
npm run build
npx playwright install chromium   # first run only
npm run test:e2e
```

## Honest status

| Claim | Evidence | Status |
|---|---|---|
| The parser handles the checked-in English, Hindi, Tamil and Tanglish examples | Synthetic text smoke suite: 106/106 per language | **Typed/synthetic only**; not speech-recognition accuracy or a measure of natural utterance coverage |
| The application can collect consented prompted recordings and evaluate ASR output | Dataset recorder (disabled by default), teacher ZIP export, and Whisper/IndicConformer/Vosk evaluation runner | **Implemented, opt-in and not measured**; no participant recordings are included |
| The demo solves, recovers from an incorrect step, discloses math-aware ASR repair, keeps dataset recording disabled, seals a report, checks its QR link, and replays queued offline actions | Five Playwright E2E tests; the report-flow test includes an axe scan | **Automated browser evidence**; not a full accessibility audit or device test |
| Recorded Tamil/Tanglish/Hindi speech has a known WER or parse accuracy | No real-audio benchmark has been run | **Not tested** |

Audio collection requires explicit participant or parent/guardian consent. Uploaded recordings are stored on the app server for up to 30 days; noisy/quiet labels are participant-reported, not measured sound levels. Teacher access is still a shared PIN, and student identity is a typed name. This is a prototype, not a deployment-ready authentication or child-data governance system. See [docs/TESTING_PLAN.md](docs/TESTING_PLAN.md) before making recognition claims.
