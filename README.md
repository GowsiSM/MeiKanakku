# மெய்க்கணக்கு · MeiKanakku

A voice-first mathematical reasoning verifier for Indian classrooms. Students speak solution steps in Tamil, Tanglish, English or Hindi; the app reads back what it understood, verifies each step with SymPy, finds the first invalid step, and produces a teacher-ready report.

**Listen → Understand → Confirm → Verify → Learn.**

- Design decision: [docs/DESIGN_DECISION.md](docs/DESIGN_DECISION.md) (Listening Studio + Voice Journey for students, Reasoning Canvas for teachers)
- Design system: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Docker & Compose: [docs/DOCKER.md](docs/DOCKER.md)
- Accessibility: [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)
- Testing plan: [docs/TESTING_PLAN.md](docs/TESTING_PLAN.md)
- Status and roadmap: [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md)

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

Open http://localhost:5173. Start speaking, or press "Type instead" if the browser has no speech recognition. Teacher workspace: http://localhost:5173/#/teacher (PIN from `TEACHER_PIN`, default `2468` in `.env.example`).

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
cp .env.example .env                    # optional; compose has working defaults
docker compose up -d --build            # app at http://localhost:8080 (or: make docker-up)
WITH_ASR=1 ASR_ENGINE=whisper docker compose up -d --build  # adds CPU PyTorch + Whisper + IndicConformer + ffmpeg
```

See [docs/DOCKER.md](docs/DOCKER.md) for standalone image builds, security hardening, volume backups, and all configuration variables. `docker compose config` passes; live `docker build` / `docker compose up` requires Docker daemon socket access.

## Speech recognition modes

| Mode | How | Needs |
|---|---|---|
| Browser (default) | Web Speech API in Chromium/Safari | internet, a supporting browser |
| Server | MediaRecorder → `/api/transcribe` → `ASR_ENGINE` | `requirements-asr.txt`, model downloads |

Switch in Settings. `ASR_ENGINE=mock` returns fixed text for demos. See `.env.example`.

## Tests

```bash
cd backend && python -m pytest -q      # 28 tests
cd frontend && npm test && npm run build
```

## Honest status

The language pipeline (lexicon, parser, verifier, workflow, report) is tested. Recognition quality for real Tamil/Tanglish speech is **not measured**; run the evaluation in `docs/TESTING_PLAN.md` before making accuracy claims. Teacher access is a shared PIN and students are identified by a typed name; this is a prototype, not a deployment-ready authentication model.
