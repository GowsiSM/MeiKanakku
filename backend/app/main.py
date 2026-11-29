from __future__ import annotations

import os
import re
import secrets
import hashlib
import asyncio
import threading
import time
import zipfile
from collections import Counter, defaultdict, deque
from io import BytesIO, StringIO
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import asr, dataset, db, practice, report, service
from .lexicon import PRACTICE_PROBLEMS
from .parser import parse_utterance

Lang = Literal["en", "ta", "ta-en", "hi"]

_rate_lock = threading.Lock()
_request_times: dict[str, deque[float]] = defaultdict(deque)
_api_rate_limit = int(os.getenv("API_RATE_LIMIT", "600"))
if _api_rate_limit < 1:
    raise RuntimeError("API_RATE_LIMIT must be a positive number")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    dataset.cleanup_expired()
    db.purge_expired_idempotency(datetime.now(timezone.utc).isoformat(timespec="seconds"))
    async def expire_regularly():
        while True:
            await asyncio.sleep(60 * 60)
            await asyncio.to_thread(dataset.cleanup_expired)
            await asyncio.to_thread(
                db.purge_expired_idempotency,
                datetime.now(timezone.utc).isoformat(timespec="seconds"),
            )

    cleanup_task = asyncio.create_task(expire_regularly())
    try:
        yield
    finally:
        cleanup_task.cancel()
        try:
            await cleanup_task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="மெய்க்கணக்கு · MeiKanakku API", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def limit_api_requests(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.url.path != "/api/health":
        client = request.client.host if request.client else "unknown"
        now = time.monotonic()
        with _rate_lock:
            requests = _request_times[client]
            while requests and now - requests[0] >= 60:
                requests.popleft()
            if not requests:
                _request_times.pop(client, None)
                requests = _request_times[client]
            if len(requests) >= _api_rate_limit:
                return JSONResponse({"detail": "API request limit exceeded; try again shortly."}, status_code=429,
                                    headers={"Retry-After": "60"})
            requests.append(now)
    key = request.headers.get("Idempotency-Key")
    if key and request.method == "POST" and request.url.path.startswith("/api/sessions/"):
        now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
        db.purge_expired_idempotency(now_iso)
        payload = await request.body()
        request_hash = hashlib.sha256(payload).hexdigest()
        saved = db.one(
            """SELECT request_path,request_hash,response_body,response_status FROM idempotency_records
               WHERE idempotency_key=? AND expires_at>?""",
            (key, now_iso),
        )
        if saved:
            if saved["request_path"] != request.url.path or saved["request_hash"] != request_hash:
                return JSONResponse({"detail": "Idempotency key was reused for a different request."}, status_code=409)
            return Response(content=saved["response_body"], status_code=saved["response_status"],
                            media_type="application/json")
        response = await call_next(request)
        body = b"".join([chunk async for chunk in response.body_iterator])
        if response.status_code < 500:
            db.execute(
                """INSERT OR IGNORE INTO idempotency_records
                   (idempotency_key,request_path,request_hash,response_body,response_status,created_at,expires_at)
                   VALUES (?,?,?,?,?,?,?)""",
                (key, request.url.path, request_hash, body, response.status_code, now_iso,
                 (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(timespec="seconds")),
            )
        headers = dict(response.headers)
        headers.pop("content-length", None)
        return Response(content=body, status_code=response.status_code, headers=headers,
                        background=response.background)
    return await call_next(request)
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
    if not pin or not secrets.compare_digest(x_teacher_pin or "", pin):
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


class TeacherCommentIn(BaseModel):
    step_id: int
    text: str = Field(min_length=1, max_length=500)


class JustificationIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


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


@app.get("/api/dataset/prompts/{language}")
def dataset_prompts(language: Lang):
    return dataset.prompts(language)


@app.get("/api/dataset/status")
def dataset_status():
    return {"enabled": dataset.recording_enabled(), "retention_days": dataset.RETENTION_DAYS}


@app.post("/api/dataset/recordings", status_code=201)
async def upload_dataset_recording(
    file: UploadFile = File(...),
    language: Lang = Form(...),
    prompt_id: str = Form(...),
    speaker_id: str = Form(...),
    condition: Literal["quiet", "noisy"] = Form(...),
    consent_confirmed: bool = Form(False),
):
    if not dataset.recording_enabled():
        raise HTTPException(403, "speech dataset recording is disabled; enable DATASET_RECORDING_ENABLED to collect audio")
    if not consent_confirmed:
        raise HTTPException(422, "explicit participant or parent/guardian consent is required")
    if not re.fullmatch(r"speaker-[0-9]{2,4}", speaker_id):
        raise HTTPException(422, "speaker ID must use the pseudonymous speaker-NN format, such as speaker-07")
    prompt = next((p for p in dataset.prompts(language) if p["id"] == prompt_id), None)
    if not prompt:
        raise HTTPException(422, "unknown prompt for the selected language")
    suffix = os.path.splitext(file.filename or "")[1].lower()
    if suffix not in {".webm", ".wav", ".ogg", ".m4a", ".mp4", ".mp3"}:
        raise HTTPException(415, "unsupported audio format")
    data = await file.read(15 * 1024 * 1024 + 1)
    if not data:
        raise HTTPException(422, "audio recording is empty")
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "audio too large")

    dataset.cleanup_expired()
    recording_id = secrets.token_hex(16)
    directory = dataset.storage_dir()
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{recording_id}{suffix}"
    path.write_bytes(data)
    created = datetime.now(timezone.utc).isoformat(timespec="seconds")
    expiration = dataset.expires_at()
    try:
        db.execute(
            """INSERT INTO dataset_recordings(id,speaker_id,language,prompt_id,prompt_text,
               expected_expression,condition,consent_version,file_path,created_at,expires_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
            (recording_id, speaker_id, language, prompt_id, prompt["text"], prompt["expected_expression"],
             condition, dataset.CONSENT_VERSION, str(path), created, expiration),
        )
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {"id": recording_id, "expires_at": expiration, "retention_days": dataset.RETENTION_DAYS}


@app.get("/api/teacher/dataset-recordings.zip", dependencies=[Depends(teacher_only)])
def export_dataset_recordings():
    dataset.cleanup_expired()
    rows = db.query(
        """SELECT id,speaker_id,language,prompt_text,expected_expression,condition,
           consent_version,file_path,created_at,expires_at
           FROM dataset_recordings ORDER BY created_at"""
    )
    archive = BytesIO()
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zipped:
        labels = StringIO()
        import csv
        writer = csv.writer(labels)
        writer.writerow(["file", "speaker_id", "language", "reference_text", "expected_expression", "condition", "consent_version", "created_at", "expires_at"])
        for row in rows:
            audio_path = dataset.storage_dir() / os.path.basename(row["file_path"])
            if not audio_path.is_file():
                continue
            filename = f"audio/{row['id']}{audio_path.suffix}"
            zipped.write(audio_path, filename)
            writer.writerow([
                filename, row["speaker_id"], row["language"], row["prompt_text"],
                row["expected_expression"], row["condition"], row["consent_version"],
                row["created_at"], row["expires_at"],
            ])
        zipped.writestr("labels.csv", labels.getvalue())
    archive.seek(0)
    return StreamingResponse(
        archive, media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="meikanakku-speech-dataset.zip"'},
    )


@app.delete("/api/teacher/dataset-recordings/{recording_id}", dependencies=[Depends(teacher_only)])
def delete_dataset_recording(recording_id: str):
    row = db.one("SELECT file_path FROM dataset_recordings WHERE id=?", (recording_id,))
    if not row:
        raise HTTPException(404, "recording not found")
    db.execute("DELETE FROM dataset_recordings WHERE id=?", (recording_id,))
    (dataset.storage_dir() / os.path.basename(row["file_path"])).unlink(missing_ok=True)
    return {"deleted": True}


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


@app.post("/api/sessions/{sid}/justification")
def justify(sid: str, body: JustificationIn):
    return service.justify_step(sid, body.text)


@app.get("/api/sessions/{sid}/report")
def get_report(sid: str):
    service.get_session(sid)
    return report.build_report(sid)


@app.get("/api/sessions/{sid}/verify")
def verify_report(
    sid: str,
    report_token: str | None = Header(default=None, alias="X-Report-Verification"),
    x_teacher_pin: str | None = Header(default=None),
):
    session = db.one("SELECT verification_token_hash FROM sessions WHERE id=?", (sid,))
    authenticated_teacher = bool(os.getenv("TEACHER_PIN")) and secrets.compare_digest(
        x_teacher_pin or "", os.getenv("TEACHER_PIN", "")
    )
    expected_hash = session["verification_token_hash"] if session else None
    supplied_hash = hashlib.sha256(report_token.encode("ascii", "ignore")).hexdigest() if report_token else ""
    if not session or not authenticated_teacher and (
        not expected_hash or not secrets.compare_digest(supplied_hash, expected_hash)
    ):
        raise HTTPException(404, "report not found")
    return report.verify_integrity(sid)


@app.get("/api/sessions/{sid}/practice")
def practice_from_report(sid: str):
    service.get_session(sid)
    rep = report.build_report(sid)
    category = (rep["first_invalid_step"] or {}).get("error_category") or "one_side_only"
    return practice.generate(category, sid)


@app.get("/api/sessions/{sid}/hint-example")
def hint_example(sid: str):
    service.get_session(sid)
    rows = db.query(
        "SELECT error_category FROM steps WHERE session_id=? AND verification='invalid' ORDER BY id DESC LIMIT 1",
        (sid,),
    )
    category = rows[0]["error_category"] if rows else "one_side_only"
    # A sign-error exercise's first operation can itself reveal x; use a checked
    # two-step example instead so the hint ladder never gives the final answer.
    safe_category = "one_side_only" if category == "sign_error" else category or "one_side_only"
    item = practice.generate(safe_category, sid)["items"][0]
    return {"problem": item["problem"], "correct_step": item["correct_step"], "verified": item["verified"]}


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


@app.get("/api/teacher/submissions/{sid}/comments", dependencies=[Depends(teacher_only)])
def list_teacher_comments(sid: str):
    service.get_session(sid)
    return db.query(
        "SELECT id,step_id,comment_text,created_at FROM teacher_comments WHERE session_id=? ORDER BY id",
        (sid,),
    )


@app.post("/api/teacher/submissions/{sid}/comments", status_code=201, dependencies=[Depends(teacher_only)])
def add_teacher_comment(sid: str, body: TeacherCommentIn):
    service.get_session(sid)
    if not db.one("SELECT id FROM steps WHERE id=? AND session_id=?", (body.step_id, sid)):
        raise HTTPException(404, "step not found")
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "comment cannot be blank")
    comment_id = db.execute(
        "INSERT INTO teacher_comments(session_id,step_id,comment_text,created_at) VALUES (?,?,?,?)",
        (sid, body.step_id, text, service.now()),
    )
    return db.one(
        "SELECT id,step_id,comment_text,created_at FROM teacher_comments WHERE id=?",
        (comment_id,),
    )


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
