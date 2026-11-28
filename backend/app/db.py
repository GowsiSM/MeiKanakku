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
  report_signature TEXT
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
  in_chain INTEGER NOT NULL DEFAULT 0,
  replaces_id INTEGER,
  created_at TEXT NOT NULL,
  confirmed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_steps_session ON steps(session_id);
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
