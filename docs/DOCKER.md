# Docker Images & Compose Orchestration

MeiKanakku runs as two separate, minimal container images orchestrated by [docker-compose.yml](../docker-compose.yml):

```text
Host :8080 ──► meikanakku-frontend (nginx:1.27-alpine, UID 101, port 8080, read-only rootfs)
                  ├── /               ──► static SPA + PWA assets (/usr/share/nginx/html)
                  ├── /healthz        ──► 200 ok
                  └── /api/           ──► proxy_pass http://backend:8000 (bridge: meikanakku)
                                             │
Host 127.0.0.1:8000 ─────────────────────────┴──► meikanakku-backend (python:3.12-slim, UID 10001, port 8000, read-only rootfs)
                                                     ├── /data            ◄── volume: gv-data (SQLite DB)
                                                     ├── /home/gv/.cache  ◄── volume: hf-cache (Whisper / IndicConformer)
                                                     └── /tmp             ◄── tmpfs (128 MiB)
```

---

## Separate Images

### 1. Backend Image (`meikanakku-backend`)

Defined in [backend/Dockerfile](../backend/Dockerfile) with context exclusions in [backend/.dockerignore](../backend/.dockerignore).

**Build stages & size optimizations:**
- **Stage 1 (`builder`, `python:3.12-slim`):**
  - Creates an isolated virtual environment at `/opt/venv`.
  - Uses a BuildKit cache mount (`--mount=type=cache,target=/root/.cache/pip`) with `--no-compile` so pip cache never enters any image layer.
  - Installs only runtime dependencies from [backend/requirements.txt](../backend/requirements.txt) (dev/test tools in `requirements-dev.txt` are excluded).
  - When `WITH_ASR=1`, installs [backend/requirements-asr.txt](../backend/requirements-asr.txt) with `--extra-index-url ${TORCH_INDEX_URL}` defaulting to `https://download.pytorch.org/whl/cpu` (CPU-only PyTorch wheels instead of multi-gigabyte CUDA packages).
  - Removes `pip` binaries and packages from `/opt/venv`, strips transient `__pycache__` directories, and precompiles bytecode (`python -m compileall`) for faster container startup.
- **Stage 2 (`runtime`, `python:3.12-slim`):**
  - Copies only `/opt/venv` and `backend/app` (precompiled) into `/srv`.
  - Installs `ffmpeg` (`--no-install-recommends`, apt lists cleaned) **only** when `WITH_ASR=1`.
  - Runs as unprivileged user `gv` (`10001:10001`, `--no-log-init`, `/sbin/nologin`) with `PYTHONDONTWRITEBYTECODE=1` so the root filesystem can remain read-only.
  - Runs Uvicorn with `--workers 1 --proxy-headers --forwarded-allow-ips "*"` (single worker avoids multi-process SQLite write contention).
  - Built-in `HEALTHCHECK` probes `http://127.0.0.1:8000/api/health` every 15s.

### 2. Frontend Image (`meikanakku-frontend`)

Defined in [frontend/Dockerfile](../frontend/Dockerfile) with Nginx configuration in [frontend/nginx.conf](../frontend/nginx.conf) and context exclusions in [frontend/.dockerignore](../frontend/.dockerignore).

**Build stages & size optimizations:**
- **Stage 1 (`build`, `node:22-alpine`):**
  - Installs dependencies cleanly with `npm ci --no-audit --no-fund` and BuildKit cache mount (`--mount=type=cache,target=/root/.npm`).
  - Runs `npm run build` (`tsc --noEmit && vite build`), producing only static hashed bundles in `/app/dist`.
- **Stage 2 (`runtime`, `nginx:1.27-alpine`):**
  - Drops default Nginx HTML/configs and copies only `/app/dist` and `frontend/nginx.conf` (Node.js and `node_modules` are never present in the final image).
  - Runs unprivileged as `101:101` (`nginx`) on port `8080`, with PID and Nginx temp buffers routed to `/tmp/*` for full `read_only: true` compatibility.
  - Enables `gzip` compression (level 6) across HTML, CSS, JS, JSON, SVG, WOFF2, and Web App Manifest payloads.
  - Sets `Cache-Control: public, immutable` (1 year) for hashed `/assets/*`, `7d` for `/favicon.svg`, and `no-cache` (`expires -1`) for `index.html`, `/sw.js`, and `/manifest.webmanifest` so service worker updates take effect immediately.
  - Applies security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy: microphone=(self)`).
  - Proxies `/api/` to `http://backend:8000` using Docker's internal DNS (`resolver 127.0.0.11`) and a `120s` read timeout to accommodate CPU-bound ASR transcription.
  - Built-in `HEALTHCHECK` probes `http://127.0.0.1:8080/healthz` every 15s.

---

## Compose Orchestration

[docker-compose.yml](../docker-compose.yml) wires both images under project name `meikanakku`:

- **Ordered startup:** `frontend` waits on `backend` with `condition: service_healthy`.
- **Network isolation:** Both services join the dedicated `meikanakku` bridge network. Only `frontend` (`8080`) is published on all interfaces by default; `backend` (`8000`) binds to `127.0.0.1` for local Swagger/API inspection.
- **Hardening on every container:** `init: true`, `read_only: true`, `security_opt: [no-new-privileges:true]`, `cap_drop: [ALL]`, `restart: unless-stopped`, and bounded `tmpfs` mounts for `/tmp`.
- **Persistent storage:**
  - `gv-data` mounted at `/data` (stores `ganit_vaani.db`)
  - `hf-cache` mounted at `/home/gv/.cache` (persists downloaded Whisper / IndicConformer weights when `WITH_ASR=1`)
- **Log rotation:** `json-file` driver capped at `10m` per file with `max-file: 3`.
- **Optional `.env`:** `env_file` uses `required: false`, and an unset `TEACHER_PIN` leaves teacher APIs disabled, so `docker compose up` works without secret keys or a copied `.env` file.
- **Dataset recording:** `DATASET_RECORDING_ENABLED` defaults to `false`; set it explicitly to `true` only after consent and applicable data-governance requirements are addressed.

---

## Usage

### Quick start (default browser / mock ASR mode)

```bash
# Optional: copy .env.example to configure a teacher PIN or other overrides.
docker compose up --build     # foreground (or: make docker)
docker compose up -d --build  # detached   (or: make docker-up)
```

Open **http://localhost:8080** for the app and **http://127.0.0.1:8000/docs** for the backend OpenAPI UI.

### With server-side ASR (`WITH_ASR=1`)

```bash
# CPU-only PyTorch wheels + faster-whisper + IndicConformer + ffmpeg
WITH_ASR=1 ASR_ENGINE=whisper docker compose up -d --build

# Or auto mode (English -> Whisper, Tamil/Tanglish/Hindi -> IndicConformer)
WITH_ASR=1 ASR_ENGINE=auto docker compose up -d --build

# Optional CUDA PyTorch wheels instead of CPU-only
WITH_ASR=1 TORCH_INDEX_URL=https://pypi.org/simple docker compose up -d --build
```

### Building standalone images

```bash
docker build -t meikanakku-backend:latest ./backend
docker build --build-arg WITH_ASR=1 -t meikanakku-backend:asr ./backend
docker build -t meikanakku-frontend:latest ./frontend
```

### Makefile shortcuts

| Target | Command | Description |
|---|---|---|
| `make docker` | `docker compose up --build` | Build and run foreground |
| `make docker-build` | `docker compose build` | Build both images |
| `make docker-up` | `docker compose up -d --build` | Build and run detached |
| `make docker-down` | `docker compose down` | Stop and remove containers |
| `make docker-logs` | `docker compose logs -f` | Tail service logs |
| `make docker-ps` | `docker compose ps` | Show container status and health |

### Backing up or resetting SQLite data

```bash
# Back up the database from the gv-data volume
docker compose exec backend cp /data/ganit_vaani.db /tmp/backup.db
docker compose cp backend:/tmp/backup.db ./ganit_vaani.backup.db

# Stop and wipe persistent volumes (destructive)
docker compose down -v
```

---

## Configuration Variables

All container-relevant variables in [.env.example](../.env.example):

| Variable | Default | Purpose |
|---|---|---|
| `IMAGE_TAG` | `latest` | Tag applied to built `meikanakku-backend` and `meikanakku-frontend` images |
| `WITH_ASR` | `0` | Set to `1` to install `ffmpeg`, `faster-whisper`, `torch`, `torchaudio`, `transformers`, `silero-vad` |
| `TORCH_INDEX_URL` | `https://download.pytorch.org/whl/cpu` | Wheel index used for PyTorch when `WITH_ASR=1` |
| `TEACHER_PIN` | empty | Optional shared PIN; teacher APIs remain disabled while empty |
| `DATASET_RECORDING_ENABLED` | `false` | Explicitly opt in to child/participant audio collection |
| `FRONTEND_PORT` | `8080` | Host port mapped to frontend container port `8080` |
| `BACKEND_BIND` | `127.0.0.1` | Host interface for direct backend port mapping |
| `BACKEND_PORT` | `8000` | Host port mapped to backend container port `8000` |
| `VITE_API_BASE` | `""` | Optional build-time API origin override for frontend |
| `DATABASE_PATH` | `/data/ganit_vaani.db` | SQLite path inside the backend container |
| `CORS_ORIGINS` | `http://localhost:8080,http://localhost:5173` | Allowed browser origins for direct API access |
| `TEACHER_PIN` | required | Shared teacher workspace PIN; configure a strong value. Empty/unset values deny access. Use an OIDC provider for deployment. |
| `API_RATE_LIMIT` | `600` | Approximate per-process API requests per client IP per minute; use a shared gateway limiter in multi-worker deployments. |
| `REPORT_SIGNING_SECRET` | `""` | Optional HMAC-SHA256 secret for signed reports |
| `ASR_ENGINE` | `mock` | Server ASR adapter (`mock`, `whisper`, `indic`, `auto`) |
