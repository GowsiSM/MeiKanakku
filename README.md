# மெய்க்கணக்கு · MeiKanakku

A voice-first mathematical reasoning verifier for Indian classrooms. Students speak solution steps in Tamil, Tanglish, English or Hindi; the app reads back what it understood, verifies each step with SymPy, finds the first invalid step, and produces a teacher-ready report.

**Listen → Understand → Confirm → Verify → Learn.**

- Design decision: [docs/DESIGN_DECISION.md](docs/DESIGN_DECISION.md) (Listening Studio + Voice Journey for students, Reasoning Canvas for teachers)
- Design system: [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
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

```bash
cp .env.example .env
docker compose up --build          # app at http://localhost:8080
WITH_ASR=1 docker compose up --build   # also installs Whisper / IndicConformer (large)
```

The Docker files have not been run in the authoring environment.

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
