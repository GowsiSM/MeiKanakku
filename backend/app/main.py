from __future__ import annotations

import base64
import os
from collections import Counter
from typing import Literal

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import asr, db, report, sarvam, service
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


class Utterance(BaseModel):
    text: str = Field(max_length=500)
    language: Lang | None = None
    engine: str | None = "browser"
    confidence: float | None = Field(default=None, ge=0, le=1)
    source: Literal["speech", "typed"] = "speech"


class Confirm(BaseModel):
    decision: Literal["yes", "no"] | None = None
    spoken: str | None = Field(default=None, max_length=200)


class ParseIn(BaseModel):
    text: str = Field(max_length=500)


class FeedbackAudioIn(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    language: Lang = "en"


def _feedback_cache_lang(language: str) -> str:
    return "ta" if language in ("ta", "ta-en") else language


def get_or_create_feedback_audio(text: str, language: Lang) -> dict:
    """Translate (unless en) and synthesize feedback audio, caching in SQLite by (text, language)."""
    cache_lang = _feedback_cache_lang(language)
    cached = db.one(
        "SELECT translated_text, audio_base64, mime FROM feedback_audio_cache WHERE text=? AND language=?",
        (text, cache_lang),
    )
    if cached:
        return {
            "translated_text": cached["translated_text"],
            "audio_base64": cached["audio_base64"],
            "mime": cached["mime"],
            "cached": True,
            "reason": None,
        }

    translated = text
    if language != "en":
        try:
            translated = sarvam.translate(text, language)
        except sarvam.SarvamUnavailable as exc:
            return {
                "translated_text": text,
                "audio_base64": None,
                "mime": None,
                "cached": False,
                "reason": exc.reason,
            }

    try:
        audio_bytes = sarvam.tts(translated, language)
    except sarvam.SarvamUnavailable as exc:
        return {
            "translated_text": translated,
            "audio_base64": None,
            "mime": None,
            "cached": False,
            "reason": exc.reason,
        }

    audio_b64 = base64.b64encode(audio_bytes).decode("ascii")
    mime = "audio/wav"
    db.execute(
        "INSERT OR REPLACE INTO feedback_audio_cache(text, language, translated_text, audio_base64, mime, created_at) "
        "VALUES (?,?,?,?,?,?)",
        (text, cache_lang, translated, audio_b64, mime, service.now()),
    )
    return {
        "translated_text": translated,
        "audio_base64": audio_b64,
        "mime": mime,
        "cached": False,
        "reason": None,
    }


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


@app.post("/api/feedback-audio")
def feedback_audio(body: FeedbackAudioIn):
    """Translate feedback text and synthesize spoken audio via Sarvam, degrading gracefully on failure."""
    return get_or_create_feedback_audio(body.text, body.language)


@app.post("/api/sessions")
def new_session(body: NewSession):
    return service.create_session(body.student_name, body.language, body.problem_id)


@app.get("/api/sessions/{sid}")
def get_session(sid: str):
    return service.session_state(sid)


@app.post("/api/sessions/{sid}/utterance")
def utterance(sid: str, body: Utterance):
    return service.submit_utterance(sid, body.text, body.language, body.engine, body.confidence, body.source)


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
        out.append({"id": s["id"], "student_name": s["student_name"], "language": s["language"],
                    "submitted_at": s["submitted_at"], "problem": rep["problem"], "solved": rep["solved"],
                    "valid_steps": rep["valid_steps"], "invalid_attempts": rep["invalid_attempts"],
                    "first_error_category": fi["error_category"] if fi else None,
                    "needs_review": bool(fi) or not rep["solved"]})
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
