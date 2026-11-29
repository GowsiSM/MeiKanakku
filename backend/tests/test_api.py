import os
import zipfile
from io import BytesIO
from pathlib import Path
os.environ["DATABASE_PATH"] = ":memory:"
os.environ["TEACHER_PIN"] = "test-pin"
os.environ["ASR_MOCK_TEXT"] = "two x plus four equals ten"
from fastapi.testclient import TestClient
from app import db
from app.main import app

c = TestClient(app, headers={"X-Teacher-Pin": "test-pin"})

def say(sid, text, decision="yes"):
    r = c.post(f"/api/sessions/{sid}/utterance", json={"text": text}).json()
    assert r["phase"] == "awaiting_confirmation", r
    return c.post(f"/api/sessions/{sid}/confirm", json={"decision": decision}).json()

def test_full_flow_with_error_and_report(monkeypatch):
    db.reset()
    s = c.post("/api/sessions", json={"student_name": "Asha", "language": "ta-en", "problem_id": "p1"}).json()
    sid = s["session"]["id"]
    assert s["phase"] == "awaiting_step"
    r = say(sid, "Dono taraf se chaar minus")
    assert r["chain"][-1]["expression_display"] == "2x = 6" and r["last_result"]["status"] == "verified"
    r = say(sid, "x equals six")
    assert r["last_result"]["status"] == "invalid" and len(r["chain"]) == 2
    r = say(sid, "x equals three")
    assert r["solved"] and r["phase"] == "solved"
    c.post(f"/api/sessions/{sid}/submit")
    rep = c.get(f"/api/sessions/{sid}/report").json()
    assert rep["first_invalid_step"]["raw_asr_transcript"] == "x equals six"
    assert rep["first_invalid_step"]["error_category"] == "one_side_only"
    assert rep["final_answer"] == "x = 3"
    assert "Raw ASR" in c.get(f"/api/sessions/{sid}/report.html").text
    sub = c.get("/api/teacher/submissions").json()
    assert sub[0]["needs_review"] and c.get("/api/teacher/insights").json()["total_submissions"] == 1

def test_correction_keeps_raw_immutable():
    db.reset()
    sid = c.post("/api/sessions", json={"language": "en"}).json()["session"]["id"]
    c.post(f"/api/sessions/{sid}/utterance", json={"text": "two x plus five equals ten"})
    c.post(f"/api/sessions/{sid}/confirm", json={"decision": "no"})
    r = c.post(f"/api/sessions/{sid}/utterance", json={"text": "two x plus four equals ten"}).json()
    r = c.post(f"/api/sessions/{sid}/confirm", json={"spoken": "yes"}).json()
    raws = [s["raw_transcript"] for s in r["steps"]]
    assert "two x plus five equals ten" in raws and r["problem"]["expression_display"] == "2x + 4 = 10"
    assert r["steps"][0]["state"] == "superseded"

def test_claim_mismatch_is_separate_error():
    db.reset()
    sid = c.post("/api/sessions", json={"language": "en", "problem_id": "p1"}).json()["session"]["id"]
    r = say(sid, "subtract four from both sides so 2x equals 7")
    assert r["last_result"]["status"] == "invalid"
    assert r["last_result"]["category"] == "claim_mismatch"
    assert r["chain"][-1]["expression_display"] == "2x + 4 = 10"

def test_unclear_confirmation_asks_again():
    db.reset()
    sid = c.post("/api/sessions", json={}).json()["session"]["id"]
    c.post(f"/api/sessions/{sid}/utterance", json={"text": "x plus one equals two"})
    r = c.post(f"/api/sessions/{sid}/confirm", json={"spoken": "mmm"}).json()
    assert r["unclear_confirmation"] and r["phase"] == "awaiting_confirmation"

def test_undo_and_errors():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    assert c.post(f"/api/sessions/{sid}/undo").status_code == 409
    say(sid, "subtract four from both sides")
    assert len(c.post(f"/api/sessions/{sid}/undo").json()["chain"]) == 1
    assert c.get("/api/sessions/nope").status_code == 404

def test_audio_mock_engine(monkeypatch):
    db.reset()
    monkeypatch.setenv("ASR_ENGINE", "mock")
    sid = c.post("/api/sessions", json={}).json()["session"]["id"]
    r = c.post(f"/api/sessions/{sid}/audio", files={"file": ("a.webm", b"123")}, data={"language": "en"})
    assert r.status_code == 200 and r.json()["pending"]["expression_display"] == "2x + 4 = 10"

def test_teacher_pin(monkeypatch):
    monkeypatch.setenv("TEACHER_PIN", "1234")
    unauthenticated = TestClient(app)
    assert unauthenticated.get("/api/teacher/insights").status_code == 401
    assert unauthenticated.get("/api/teacher/insights", headers={"X-Teacher-Pin": "1234"}).status_code == 200

def test_dataset_recording_requires_consent_and_expires(monkeypatch, tmp_path):
    from datetime import datetime, timedelta, timezone
    from app import dataset

    db.reset()
    monkeypatch.setenv("DATASET_RECORDING_ENABLED", "true")
    monkeypatch.setenv("DATASET_AUDIO_DIR", str(tmp_path))
    prompt = c.get("/api/dataset/prompts/ta-en").json()[0]
    assert len(c.get("/api/dataset/prompts/ta-en").json()) >= 100
    common = {
        "language": "ta-en", "prompt_id": prompt["id"], "speaker_id": "speaker-07",
        "condition": "quiet",
    }
    refused = c.post("/api/dataset/recordings", data=common,
                     files={"file": ("sample.webm", b"audio", "audio/webm")})
    assert refused.status_code == 422
    with_personal_identifier = c.post(
        "/api/dataset/recordings",
        data={**common, "speaker_id": "JaneDoe", "consent_confirmed": "true"},
        files={"file": ("sample.webm", b"audio", "audio/webm")},
    )
    assert with_personal_identifier.status_code == 422
    accepted = c.post("/api/dataset/recordings", data={**common, "consent_confirmed": "true"},
                      files={"file": ("sample.webm", b"audio", "audio/webm")})
    assert accepted.status_code == 201
    saved = db.one("SELECT * FROM dataset_recordings WHERE id=?", (accepted.json()["id"],))
    assert saved["expected_expression"] == prompt["expected_expression"]
    assert saved["speaker_id"] == "speaker-07" and saved["consent_version"]
    with zipfile.ZipFile(BytesIO(c.get("/api/teacher/dataset-recordings.zip").content)) as exported:
        assert "labels.csv" in exported.namelist()
        assert any(name.startswith("audio/") for name in exported.namelist())
    old = (datetime.now(timezone.utc) - timedelta(days=31)).isoformat(timespec="seconds")
    db.execute("UPDATE dataset_recordings SET expires_at=?", (old,))
    assert dataset.cleanup_expired() == 1
    assert db.one("SELECT id FROM dataset_recordings WHERE id=?", (accepted.json()["id"],)) is None
    assert not Path(saved["file_path"]).exists()

def test_dataset_recording_disabled_by_default(monkeypatch, tmp_path):
    db.reset()
    monkeypatch.delenv("DATASET_RECORDING_ENABLED", raising=False)
    monkeypatch.setenv("DATASET_AUDIO_DIR", str(tmp_path))
    assert c.get("/api/dataset/status").json()["enabled"] is False
    response = c.post("/api/dataset/recordings", data={
        "language": "ta-en", "prompt_id": "ta-en-000", "speaker_id": "speaker-07",
        "condition": "quiet", "consent_confirmed": "true",
    }, files={"file": ("sample.webm", b"audio", "audio/webm")})
    assert response.status_code == 403
    assert list(tmp_path.iterdir()) == []

def test_justification_hint_and_transcript_only_teacher_comments():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    state = say(sid, "subtract four from both sides")
    assert state["chain"][-1]["verification"] == "verified"
    step_id = state["chain"][-1]["id"]
    rejected = c.post(f"/api/sessions/{sid}/justification", json={"text": "because I said so"})
    assert rejected.status_code == 200 and not rejected.json()["accepted"]
    accepted = c.post(f"/api/sessions/{sid}/justification", json={
        "text": "I apply the same operation to both sides to keep them equal.",
    })
    assert accepted.json()["accepted"]
    current = c.get(f"/api/sessions/{sid}").json()
    assert current["chain"][-1]["justification_transcript"].startswith("I apply")
    example = c.get(f"/api/sessions/{sid}/hint-example").json()
    assert example["verified"] and "final_answer" not in example
    comments = c.post(f"/api/teacher/submissions/{sid}/comments", json={
        "step_id": step_id, "text": "Good explanation, keep checking both pans.",
    })
    assert comments.status_code == 201
    assert c.get(f"/api/teacher/submissions/{sid}/comments").json()[0]["comment_text"].startswith("Good explanation")
    other = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    assert c.post(f"/api/teacher/submissions/{other}/comments", json={
        "step_id": step_id, "text": "Must not attach to another session.",
    }).status_code == 404

def test_rate_limit_returns_retry_after(monkeypatch):
    from app import main
    main._request_times.clear()
    monkeypatch.setattr(main, "_api_rate_limit", 1)
    assert c.get("/api/problems").status_code == 200
    limited = c.get("/api/problems")
    assert limited.status_code == 429 and limited.headers["retry-after"] == "60"
    main._request_times.clear()

def test_offline_idempotency_prevents_duplicate_session_mutations():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    headers = {"Idempotency-Key": "offline-test-utterance"}
    path = f"/api/sessions/{sid}/utterance"
    first = c.post(path, headers=headers, json={"text": "subtract four from both sides"})
    replay = c.post(path, headers=headers, json={"text": "subtract four from both sides"})
    assert first.status_code == replay.status_code == 200
    assert first.json() == replay.json()
    assert len(c.get(f"/api/sessions/{sid}").json()["steps"]) == 2
    reused = c.post(path, headers=headers, json={"text": "subtract five from both sides"})
    assert reused.status_code == 409

def test_report_seal_detects_changed_record_and_checks_hmac(monkeypatch):
    db.reset()
    monkeypatch.setenv("REPORT_SIGNING_SECRET", "test-signing-key")
    created = c.post("/api/sessions", json={"problem_id": "p1"}).json()
    sid = created["session"]["id"]
    token_headers = {"X-Report-Verification": created["verification_token"]}
    public_client = TestClient(app)
    c.post(f"/api/sessions/{sid}/submit")
    assert public_client.get(f"/api/sessions/{sid}/verify").status_code == 404
    assert public_client.get(f"/api/sessions/{sid}/verify", headers={"X-Report-Verification": "wrong"}).status_code == 404
    verified = public_client.get(f"/api/sessions/{sid}/verify", headers=token_headers).json()
    assert verified["verified"] and verified["signed"] and verified["signature_valid"]
    db.execute("UPDATE steps SET expr_display='tampered' WHERE session_id=?", (sid,))
    changed = public_client.get(f"/api/sessions/{sid}/verify", headers=token_headers).json()
    assert not changed["verified"] and changed["message"] == "The report records do not match the saved integrity seal."

def test_practice_items_are_sympy_verified_and_custom_problem_starts():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    practice = c.get(f"/api/sessions/{sid}/practice").json()
    assert len(practice["items"]) == 3 and all(item["verified"] for item in practice["items"])
    started = c.post("/api/sessions", json={
        "student_name": "Asha", "language": "ta-en",
        "problem_expression": practice["items"][0]["problem"],
    }).json()
    assert started["chain"][0]["expression_display"]
    assert c.post("/api/sessions", json={"problem_expression": "x plus y"}).status_code == 422

def test_utterance_alternatives_prompt_for_ambiguous_digit():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    response = c.post(f"/api/sessions/{sid}/utterance", json={
        "text": "x equals fourteen",
        "alternatives": ["x equals fourteen", "x equals forty"],
    }).json()
    assert response["pending"]["expression_display"] == "x = 14"
    assert response["pending"]["parse"]["digit_confirmation"]["choices"] == ["14", "40"]

def test_math_aware_asr_repair_selects_equivalent_next_step():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    say(sid, "subtract four from both sides")
    response = c.post(f"/api/sessions/{sid}/utterance", json={
        "text": "x equals six",
        "alternatives": ["x equals six", "x equals three"],
    }).json()
    pending = response["pending"]
    assert pending["expression_display"] == "x = 3"
    assert pending["raw_transcript"] == "x equals six"
    assert pending["parse"]["selected_hypothesis"] == "x equals three"
    assert pending["parse"]["selection_reason"] == "valid_next_step"
    assert "x equals six" in pending["parse"]["asr_hypotheses"]

def test_math_aware_asr_repair_keeps_invalid_reading_when_no_candidate_is_valid():
    db.reset()
    sid = c.post("/api/sessions", json={"problem_id": "p1"}).json()["session"]["id"]
    say(sid, "subtract four from both sides")
    response = c.post(f"/api/sessions/{sid}/utterance", json={
        "text": "x equals six",
        "alternatives": ["x equals six", "x equals eight"],
    }).json()
    pending = response["pending"]
    assert pending["expression_display"] == "x = 6"
    assert "selection_reason" not in pending["parse"]

def test_consecutive_invalid_attempts_route_to_review_and_weekly_digest():
    db.reset()
    sid = c.post("/api/sessions", json={"student_name": "Asha", "problem_id": "p1"}).json()["session"]["id"]
    say(sid, "x equals six")
    say(sid, "x equals eight")
    c.post(f"/api/sessions/{sid}/submit")
    submissions = c.get("/api/teacher/submissions").json()
    assert submissions[0]["needs_review"] and submissions[0]["consecutive_invalid_attempts"] == 2
    digest = c.get("/api/teacher/digest").json()
    assert digest["submission_count"] == 1 and digest["student_count"] == 1
