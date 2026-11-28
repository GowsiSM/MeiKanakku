import os
os.environ["DATABASE_PATH"] = ":memory:"
os.environ.pop("TEACHER_PIN", None)  # tests must not depend on the developer's .env
os.environ["ASR_MOCK_TEXT"] = "two x plus four equals ten"
from fastapi.testclient import TestClient
from app import db
from app.main import app

c = TestClient(app)

def say(sid, text, decision="yes"):
    r = c.post(f"/api/sessions/{sid}/utterance", json={"text": text}).json()
    assert r["phase"] == "awaiting_confirmation", r
    return c.post(f"/api/sessions/{sid}/confirm", json={"decision": decision}).json()

def test_full_flow_with_error_and_report(monkeypatch):
    monkeypatch.delenv("TEACHER_PIN", raising=False)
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
    assert c.get("/api/teacher/insights").status_code == 401
    assert c.get("/api/teacher/insights", headers={"X-Teacher-Pin": "1234"}).status_code == 200
