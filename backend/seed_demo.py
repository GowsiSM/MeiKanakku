"""Seed a dedicated local demo database with three signed teacher reports."""

from __future__ import annotations

import os
from pathlib import Path

os.environ.setdefault("DATABASE_PATH", str(Path(__file__).parent / "data" / "demo.db"))
os.environ.setdefault("TEACHER_PIN", "2468")
os.environ.setdefault("REPORT_SIGNING_SECRET", "demo-only-change-this-secret-before-deployment")

from app import db, service


def step(session_id: str, text: str) -> dict:
    service.submit_utterance(session_id, text, None, "demo", 1.0, "typed")
    return service.confirm(session_id, "yes", None)


def create_report(name: str, language: str, problem_id: str, utterances: list[str]) -> str:
    session_id = service.create_session(name, language, problem_id)["session"]["id"]
    for utterance in utterances:
        step(session_id, utterance)
    service.submit_session(session_id)
    return session_id


def main() -> None:
    existing = db.query("SELECT id,student_name,status FROM sessions")
    demo_names = {"Asha Demo", "Ravi Demo", "Meena Demo"}
    if existing:
        if len(existing) == 3 and {row["student_name"] for row in existing} == demo_names:
            print("Demo database is already seeded; leaving its data unchanged.")
            return
        raise SystemExit("Refusing to seed a non-empty database. Set DATABASE_PATH to a fresh demo database.")

    reports = [
        create_report("Asha Demo", "ta-en", "p1", [
            "subtract four from both sides", "x equals six", "x equals three",
        ]),
        create_report("Ravi Demo", "hi", "p2", [
            "subtract five from both sides", "add five from both sides", "x equals four",
        ]),
        create_report("Meena Demo", "ta", "p4", [
            "2x plus 3 equals 14", "2x plus 6 equals 14", "x equals four",
        ]),
    ]
    print("Seeded three signed demo reports:")
    for session_id in reports:
        print(f"  {session_id}")


if __name__ == "__main__":
    main()
