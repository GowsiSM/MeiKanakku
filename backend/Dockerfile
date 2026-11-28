# syntax=docker/dockerfile:1.7

ARG PYTHON_VERSION=3.12-slim

FROM python:${PYTHON_VERSION} AS builder
ARG WITH_ASR=0
ARG TORCH_INDEX_URL=https://download.pytorch.org/whl/cpu

WORKDIR /build
ENV PIP_DISABLE_PIP_VERSION_CHECK=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY requirements.txt requirements-asr.txt ./
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --no-compile -r requirements.txt && \
    if [ "${WITH_ASR}" = "1" ]; then \
      pip install --no-compile --extra-index-url "${TORCH_INDEX_URL}" -r requirements-asr.txt; \
    fi && \
    rm -rf /opt/venv/bin/pip* /opt/venv/lib/python*/site-packages/pip* && \
    find /opt/venv -type d -name "__pycache__" -prune -exec rm -rf {} + && \
    python -m compileall -q -x '/tests?/' /opt/venv || true

FROM python:${PYTHON_VERSION} AS runtime
ARG WITH_ASR=0

LABEL org.opencontainers.image.title="MeiKanakku Backend" \
      org.opencontainers.image.description="FastAPI + SymPy mathematical reasoning verifier API" \
      org.opencontainers.image.source="https://github.com/GowsiSM/MeiKanakku"

WORKDIR /srv

RUN if [ "${WITH_ASR}" = "1" ]; then \
      apt-get update && \
      apt-get install -y --no-install-recommends ffmpeg && \
      rm -rf /var/lib/apt/lists/*; \
    fi && \
    groupadd -r -g 10001 gv && \
    useradd -r -u 10001 -g gv -m -d /home/gv -s /sbin/nologin --no-log-init gv && \
    mkdir -p /data /home/gv/.cache && \
    chown -R gv:gv /data /home/gv

COPY --from=builder /opt/venv /opt/venv
COPY app ./app

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    HOME=/home/gv \
    DATABASE_PATH=/data/ganit_vaani.db \
    ASR_ENGINE=mock

RUN python -m compileall -q /srv/app && \
    chmod -R a+rX /srv/app

ENV PYTHONDONTWRITEBYTECODE=1

USER 10001:10001
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import urllib.request as u; r = u.urlopen('http://127.0.0.1:8000/api/health', timeout=3); assert r.status == 200"]

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers", "--forwarded-allow-ips", "*"]
