FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
COPY requirements.txt .
RUN pip install -r requirements.txt
# Optional: build with --build-arg WITH_ASR=1 to bake in Whisper / IndicConformer
ARG WITH_ASR=0
COPY requirements-asr.txt .
RUN if [ "$WITH_ASR" = "1" ]; then apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* && pip install -r requirements-asr.txt; fi
COPY app ./app
RUN mkdir -p /data && useradd -m gv && chown -R gv /data
USER gv
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request as u;u.urlopen('http://localhost:8000/api/health')" || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
