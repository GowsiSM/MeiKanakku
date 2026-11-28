"""Tiny SQLite layer (stdlib only)."""
from __future__ import annotations

import os
import sqlite3
import threading
from typing import Any

_lock = threading.RLock()
_conn: sqlite3.Connection | None = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  student_name TEXT NOT NULL,
  language TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  submitted_at TEXT,
  report_head TEXT,
  report_signature TEXT,
  verification_token_hash TEXT
);
CREATE TABLE IF NOT EXISTS steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  idx INTEGER,
  kind TEXT NOT NULL,            -- problem | rewrite | operation
  state TEXT NOT NULL,           -- pending | confirmed | superseded
  source TEXT NOT NULL DEFAULT 'speech',  -- speech | selected | typed
  raw_transcript TEXT,           -- immutable ASR output
  correction_transcript TEXT,    -- what the student said to correct it
  confirmed_transcript TEXT,     -- transcript the student confirmed
  asr_engine TEXT,
  asr_confidence REAL,
  language TEXT,
  expr_sym TEXT,
  expr_display TEXT,
  operation_json TEXT,
  parse_json TEXT,
  verification TEXT,             -- verified | invalid | warning | NULL
  error_category TEXT,
  hint TEXT,
  evidence_json TEXT,
  justification_transcript TEXT,
  in_chain INTEGER NOT NULL DEFAULT 0,
  replaces_id INTEGER,
  created_at TEXT NOT NULL,
  confirmed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_steps_session ON steps(session_id);
CREATE TABLE IF NOT EXISTS dataset_recordings (
  id TEXT PRIMARY KEY,
  speaker_id TEXT NOT NULL,
  language TEXT NOT NULL,
  prompt_id TEXT NOT NULL,
  prompt_text TEXT NOT NULL,
  expected_expression TEXT NOT NULL,
  condition TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  file_path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS teacher_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  step_id INTEGER NOT NULL REFERENCES steps(id),
  comment_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_teacher_comments_session ON teacher_comments(session_id,step_id);
CREATE TABLE IF NOT EXISTS idempotency_records (
  idempotency_key TEXT PRIMARY KEY,
  request_path TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_body BLOB NOT NULL,
  response_status INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
"""


def conn() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        path = os.getenv("DATABASE_PATH", "./data/ganit_vaani.db")
        if path != ":memory:":
            os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        _conn = sqlite3.connect(path, check_same_thread=False)
        _conn.row_factory = sqlite3.Row
        _conn.executescript(SCHEMA)
        columns = {row["name"] for row in _conn.execute("PRAGMA table_info(sessions)")}
        if "report_head" not in columns:
            _conn.execute("ALTER TABLE sessions ADD COLUMN report_head TEXT")
        if "report_signature" not in columns:
            _conn.execute("ALTER TABLE sessions ADD COLUMN report_signature TEXT")
        if "verification_token_hash" not in columns:
            _conn.execute("ALTER TABLE sessions ADD COLUMN verification_token_hash TEXT")
        step_columns = {row["name"] for row in _conn.execute("PRAGMA table_info(steps)")}
        if "justification_transcript" not in step_columns:
            _conn.execute("ALTER TABLE steps ADD COLUMN justification_transcript TEXT")
        _conn.commit()
    return _conn


def reset() -> None:
    """Close the connection so the next call re-opens DATABASE_PATH (used by tests)."""
    global _conn
    with _lock:
        if _conn is not None:
            _conn.close()
        _conn = None


def query(sql: str, args: tuple = ()) -> list[dict[str, Any]]:
    with _lock:
        return [dict(r) for r in conn().execute(sql, args).fetchall()]


def one(sql: str, args: tuple = ()) -> dict[str, Any] | None:
    rows = query(sql, args)
    return rows[0] if rows else None


def execute(sql: str, args: tuple = ()) -> int:
    with _lock:
        cur = conn().execute(sql, args)
        conn().commit()
        return cur.lastrowid or 0


def purge_expired_idempotency(now: str) -> None:
    execute("DELETE FROM idempotency_records WHERE expires_at<=?", (now,))
