from __future__ import annotations

import os
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import asr, db, practice, report, service
from .lexicon import PRACTICE_PROBLEMS
from .parser import parse_utterance

Lang = Literal["en", "ta", "ta-en", "hi"]

app = FastAPI(title="மெய்க்கணக்கு · MeiKanakku API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")],
    allow_methods=["*"], allow_headers=["*"],
)


@app.exception_handler(service.WorkflowError)
async def _wf(_, exc: service.WorkflowError):
    from fastapi.responses import JSONResponse
    return JSONResponse({"detail": str(exc)}, status_code=exc.status)


def teacher_only(x_teacher_pin: str | None = Header(default=None)) -> None:
    pin = os.getenv("TEACHER_PIN", "")
    if pin and x_teacher_pin != pin:
        raise HTTPException(401, "teacher PIN required")


class NewSession(BaseModel):
    student_name: str = Field(default="Student", max_length=80)
    language: Lang = "en"
    problem_id: str | None = None
    problem_expression: str | None = Field(default=None, max_length=120)


class Utterance(BaseModel):
    text: str = Field(max_length=500)
    language: Lang | None = None
    engine: str | None = "browser"
    confidence: float | None = Field(default=None, ge=0, le=1)
    source: Literal["speech", "typed"] = "speech"
    alternatives: list[Annotated[str, Field(max_length=500)]] = Field(default_factory=list, max_length=5)


class Confirm(BaseModel):
    decision: Literal["yes", "no"] | None = None
    spoken: str | None = Field(default=None, max_length=200)


class ParseIn(BaseModel):
    text: str = Field(max_length=500)


@app.get("/api/health")
def health():
    return {"status": "ok", "asr_engine": os.getenv("ASR_ENGINE", "mock")}


@app.get("/api/problems")
def problems():
    return PRACTICE_PROBLEMS


@app.post("/api/parse")
def parse(body: ParseIn):
    """Stateless parser preview, useful for tests and the ASR evaluation harness."""
    return parse_utterance(body.text).to_dict()


@app.post("/api/sessions")
def new_session(body: NewSession):
    if body.problem_id and body.problem_expression:
        raise HTTPException(422, "choose a practice problem or provide an expression, not both")
    return service.create_session(body.student_name, body.language, body.problem_id, body.problem_expression)


@app.get("/api/sessions/{sid}")
def get_session(sid: str):
    return service.session_state(sid)


@app.post("/api/sessions/{sid}/utterance")
def utterance(sid: str, body: Utterance):
    return service.submit_utterance(
        sid, body.text, body.language, body.engine, body.confidence, body.source, body.alternatives or None
    )


@app.post("/api/transcribe")
async def transcribe(file: UploadFile = File(...), language: Lang = Form("en")):
    """Audio -> text only (no session change). Lets the UI reuse one confirm/utterance flow."""
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "audio too large")
    try:
        res = asr.transcribe_bytes(data, os.path.splitext(file.filename or "")[1] or ".webm", language)
    except asr.AsrUnavailable as exc:
        raise HTTPException(501, f"ASR engine unavailable: {exc}") from exc
    return {"text": res.text, "engine": res.engine, "confidence": res.confidence}


@app.post("/api/sessions/{sid}/audio")
async def audio(sid: str, file: UploadFile = File(...), language: Lang = Form("en")):
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "audio too large")
    suffix = os.path.splitext(file.filename or "")[1] or ".webm"
    try:
        res = asr.transcribe_bytes(data, suffix, language)
    except asr.AsrUnavailable as exc:
        raise HTTPException(501, f"ASR engine unavailable: {exc}") from exc
    out = service.submit_utterance(sid, res.text, language, res.engine, res.confidence)
    out["transcript"] = res.text
    return out


@app.post("/api/sessions/{sid}/confirm")
def confirm(sid: str, body: Confirm):
    return service.confirm(sid, body.decision, body.spoken)


@app.post("/api/sessions/{sid}/undo")
def undo(sid: str):
    return service.undo(sid)


@app.post("/api/sessions/{sid}/submit")
def submit(sid: str):
    return service.submit_session(sid)


@app.get("/api/sessions/{sid}/report")
def get_report(sid: str):
    service.get_session(sid)
    return report.build_report(sid)


@app.get("/api/sessions/{sid}/verify")
def verify_report(sid: str):
    service.get_session(sid)
    return report.verify_integrity(sid)


@app.get("/api/sessions/{sid}/practice")
def practice_from_report(sid: str):
    service.get_session(sid)
    rep = report.build_report(sid)
    category = (rep["first_invalid_step"] or {}).get("error_category") or "one_side_only"
    return practice.generate(category, sid)


@app.get("/api/sessions/{sid}/report.html", response_class=HTMLResponse)
def get_report_html(sid: str):
    service.get_session(sid)
    return report.render_html(report.build_report(sid))

@app.get("/api/sessions/{sid}/report.csv")
def get_report_csv(sid: str):
    service.get_session(sid)
    rep = report.build_report(sid)
    import csv
    import io
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["step", "kind", "raw_transcript", "correction", "confirmed", "expression", "verification", "error_category", "hint"])
    for r in rep["records"]:
        writer.writerow([
            r["step_number"], r["kind"], r["raw_asr_transcript"], r["student_correction_transcript"],
            r["confirmed_transcript"], r["interpreted_expression"], r["verification"],
            r["error_category"], r["hint"],
        ])
    return Response(content=out.getvalue(), media_type="text/csv", headers={"Content-Disposition": f"attachment; filename={sid}-reasoning.csv"})


@app.get("/api/students/{name}/sessions")
def my_sessions(name: str):
    rows = db.query("SELECT * FROM sessions WHERE student_name=? ORDER BY created_at DESC LIMIT 50", (name,))
    out = []
    for s in rows:
        rep = report.build_report(s["id"])
        out.append({"id": s["id"], "language": s["language"], "status": s["status"], "created_at": s["created_at"],
                    "problem": rep["problem"], "solved": rep["solved"], "valid_steps": rep["valid_steps"],
                    "invalid_attempts": rep["invalid_attempts"]})
    return out


# ---- teacher ----
@app.get("/api/teacher/submissions", dependencies=[Depends(teacher_only)])
def teacher_submissions():
    rows = db.query("SELECT * FROM sessions WHERE status='submitted' ORDER BY submitted_at DESC LIMIT 200")
    out = []
    for s in rows:
        rep = report.build_report(s["id"])
        fi = rep["first_invalid_step"]
        consecutive_invalid = 0
        recent_steps = db.query(
            "SELECT state,verification FROM steps WHERE session_id=? ORDER BY id DESC", (s["id"],)
        )
        for step in recent_steps:
            if step["state"] != "confirmed":
                continue
            if step["verification"] == "invalid":
                consecutive_invalid += 1
            else:
                break
        out.append({"id": s["id"], "student_name": s["student_name"], "language": s["language"],
                    "submitted_at": s["submitted_at"], "problem": rep["problem"], "solved": rep["solved"],
                    "valid_steps": rep["valid_steps"], "invalid_attempts": rep["invalid_attempts"],
                    "first_error_category": fi["error_category"] if fi else None,
                    "consecutive_invalid_attempts": consecutive_invalid,
                    "needs_review": consecutive_invalid >= 2 or bool(fi) or not rep["solved"]})
    return out


@app.get("/api/teacher/submissions/{sid}", dependencies=[Depends(teacher_only)])
def teacher_detail(sid: str):
    service.get_session(sid)
    return report.build_report(sid)


@app.get("/api/teacher/insights", dependencies=[Depends(teacher_only)])
def teacher_insights():
    subs = teacher_submissions()
    cats = Counter(s["first_error_category"] for s in subs if s["first_error_category"])
    gaps = []
    for category, count in cats.items():
        gaps.append({
            "category": category,
            "count": count,
            "summary": f"{count} submission{'s' if count != 1 else ''} first failed because of {report.CATEGORY_LABEL.get(category, category).lower()}",
        })
    return {
        "total_submissions": len(subs),
        "solved": sum(1 for s in subs if s["solved"]),
        "needs_review": sum(1 for s in subs if s["needs_review"]),
        "error_patterns": [{"category": k, "label": report.CATEGORY_LABEL.get(k, k), "count": v}
                           for k, v in cats.most_common()],
        "learning_gaps": sorted(gaps, key=lambda x: x["count"], reverse=True),
        "analytics": {
            "confirmed_step_records": db.one("SELECT COUNT(*) AS c FROM steps WHERE state='confirmed'")["c"],
            "correction_attempts": db.one("SELECT COUNT(*) AS c FROM steps WHERE correction_transcript IS NOT NULL")["c"],
            "invalid_attempts": db.one("SELECT COUNT(*) AS c FROM steps WHERE verification='invalid'")["c"],
        },
    }


@app.get("/api/teacher/digest", dependencies=[Depends(teacher_only)])
def teacher_weekly_digest():
    since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat(timespec="seconds")
    rows = db.query(
        "SELECT id,student_name FROM sessions WHERE status='submitted' AND submitted_at>=? ORDER BY submitted_at DESC",
        (since,),
    )
    categories: Counter[str] = Counter()
    for row in rows:
        categories.update(report.build_report(row["id"])["error_categories"])
    return {
        "period_days": 7,
        "submission_count": len(rows),
        "student_count": len({row["student_name"] for row in rows}),
        "error_patterns": [
            {"category": category, "label": report.CATEGORY_LABEL.get(category, category), "count": count}
            for category, count in categories.most_common()
        ],
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
