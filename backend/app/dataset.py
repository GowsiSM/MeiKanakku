"""Consent-gated speech dataset storage and expiry."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import db
from . import transcript_corpus

RETENTION_DAYS = 30
CONSENT_VERSION = "2026-11-28-v1"


def prompts(language: str) -> list[dict[str, str]]:
    rows = [row for row in transcript_corpus.generated_transcripts() if row["language"] == language]
    return [
        {
            "id": f"{language}-{index:03d}",
            "language": language,
            "text": row["text"],
            "expected_expression": row["expression"],
        }
        for index, row in enumerate(rows)
        if row["kind"] == "equation"
    ]


def recording_enabled() -> bool:
    value = os.getenv("DATASET_RECORDING_ENABLED", "false").strip().lower()
    if value not in {"1", "0", "true", "false", "yes", "no", "on", "off"}:
        raise RuntimeError("DATASET_RECORDING_ENABLED must be a boolean value")
    return value in {"1", "true", "yes", "on"}


def storage_dir() -> Path:
    return Path(os.getenv("DATASET_AUDIO_DIR", "./data/dataset-recordings")).resolve()


def cleanup_expired() -> int:
    now = datetime.now(timezone.utc)
    expired = db.query("SELECT id,file_path FROM dataset_recordings WHERE expires_at<=?", (now.isoformat(timespec="seconds"),))
    for row in expired:
        try:
            Path(row["file_path"]).unlink(missing_ok=True)
        except OSError:
            raise
        db.execute("DELETE FROM dataset_recordings WHERE id=?", (row["id"],))
    return len(expired)


def expires_at() -> str:
    return (datetime.now(timezone.utc) + timedelta(days=RETENTION_DAYS)).isoformat(timespec="seconds")
