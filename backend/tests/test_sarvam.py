import base64
import json
import os

os.environ["DATABASE_PATH"] = ":memory:"

import httpx
import pytest
from fastapi.testclient import TestClient

from app import asr, db, sarvam
from app.main import app


def _mock_client(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler), timeout=sarvam.DEFAULT_TIMEOUT)


def test_protect_and_restore_math_tokens():
    src = "Your operation gives 2x = 6, but you said 2x = 7. Check 2(x + 3) = 14 and x = 3."
    masked, tokens = sarvam.protect_math_tokens(src)
    assert "{{EQ1}}" in masked
    assert "{{EQ2}}" in masked
    assert "2x = 6" not in masked
    assert "2x = 7" not in masked
    assert "2(x + 3) = 14" not in masked
    assert "x = 3" not in masked
    # Simulate a translation engine adding whitespace around placeholders
    simulated_ta = masked.replace("{{EQ1}}", "{{ EQ1 }}").replace("{{EQ2}}", "{{eq2}}")
    restored = sarvam.restore_math_tokens(simulated_ta, tokens)
    assert "2x = 6" in restored
    assert "2x = 7" in restored
    assert "2(x + 3) = 14" in restored
    assert "x = 3" in restored


def test_sarvam_missing_key(monkeypatch, tmp_path):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    audio = tmp_path / "step.webm"
    audio.write_bytes(b"webm-bytes")

    with pytest.raises(sarvam.SarvamUnavailable) as exc_stt:
        sarvam.transcribe(str(audio), "ta-en")
    assert exc_stt.value.reason == "missing_api_key"

    with pytest.raises(sarvam.SarvamUnavailable) as exc_tr:
        sarvam.translate("Try again", "ta")
    assert exc_tr.value.reason == "missing_api_key"

    with pytest.raises(sarvam.SarvamUnavailable) as exc_tts:
        sarvam.tts("Try again", "ta")
    assert exc_tts.value.reason == "missing_api_key"


def test_sarvam_transcribe_translate_tts_success(monkeypatch, tmp_path):
    monkeypatch.setenv("SARVAM_API_KEY", "test-secret-key")
    audio = tmp_path / "step.webm"
    audio.write_bytes(b"fake-audio")
    calls = []
    wav_bytes = b"RIFFdemoWAVE"

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.url.path, request.headers.get("api-subscription-key")))
        if request.url.path == "/speech-to-text":
            body = request.content.decode("latin1")
            assert 'name="model"' in body and "saaras:v4" in body
            assert 'name="mode"' in body and "codemix" in body
            assert 'name="language_code"' in body and "ta-IN" in body
            return httpx.Response(200, json={
                "request_id": "r1",
                "transcript": "ரெண்டு x plus நாலு சமம் பத்து",
                "language_code": "ta-IN",
                "language_probability": 0.92,
            })
        if request.url.path == "/translate":
            payload = json.loads(request.content.decode())
            assert payload["model"] == "sarvam-translate:v1"
            assert payload["target_language_code"] == "ta-IN"
            assert "{{EQ1}}" in payload["input"]
            assert "2x = 6" not in payload["input"]
            return httpx.Response(200, json={
                "request_id": "r2",
                "translated_text": f"உங்கள் படி {payload['input'].split()[-1]} சரி.",
                "source_language_code": "en-IN",
            })
        if request.url.path == "/text-to-speech":
            payload = json.loads(request.content.decode())
            assert payload["model"] == "bulbul:v3"
            assert payload["language_code"] == "ta-IN"
            assert payload["speech_sample_rate"] == 24000
            return httpx.Response(200, json={
                "request_id": "r3",
                "audios": [base64.b64encode(wav_bytes).decode()],
            })
        raise AssertionError(f"Unexpected path: {request.url.path}")

    with _mock_client(handler) as client:
        stt_res = sarvam.transcribe(str(audio), "ta-en", client=client)
        assert stt_res.engine == "sarvam"
        assert stt_res.text == "ரெண்டு x plus நாலு சமம் பத்து"
        assert stt_res.confidence == pytest.approx(0.92)

        tr_res = sarvam.translate("Check 2x = 6", "ta-en", client=client)
        assert "2x = 6" in tr_res
        assert "{{EQ1}}" not in tr_res

        tts_res = sarvam.tts(tr_res, "ta-en", client=client)
        assert tts_res == wav_bytes

    assert all(k == "test-secret-key" for _, k in calls)


def test_sarvam_retries_once_on_5xx_then_succeeds(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-secret-key")
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(503, json={"error": {"message": "overloaded"}})
        return httpx.Response(200, json={"translated_text": "மீண்டும் முயலவும்", "source_language_code": "en-IN"})

    with _mock_client(handler) as client:
        out = sarvam.translate("Try again", "ta", client=client)
    assert out == "மீண்டும் முயலவும்"
    assert attempts == 2


def test_sarvam_retries_once_on_timeout_then_raises(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-secret-key")
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("timed out", request=request)

    with _mock_client(handler) as client:
        with pytest.raises(sarvam.SarvamUnavailable) as exc:
            sarvam.tts("Hello", "en", client=client)
    assert exc.value.reason == "timeout"
    assert attempts == 2
    assert "test-secret-key" not in str(exc.value)


def test_asr_engine_registration(monkeypatch, tmp_path):
    monkeypatch.setenv("ASR_ENGINE", "sarvam")
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    eng = asr.get_engine("ta-en")
    assert eng.name == "sarvam"
    audio = tmp_path / "a.webm"
    audio.write_bytes(b"123")
    with pytest.raises(asr.AsrUnavailable):
        eng.transcribe(str(audio), "ta-en")


def test_feedback_audio_endpoint_cache_and_fallback(monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", ":memory:")
    db.reset()
    client = TestClient(app)

    # 1. Missing key -> graceful degradation, never crashes
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    r_fail = client.post("/api/feedback-audio", json={"text": "This step is not equivalent.", "language": "ta"})
    assert r_fail.status_code == 200
    body_fail = r_fail.json()
    assert body_fail["translated_text"] == "This step is not equivalent."
    assert body_fail["audio_base64"] is None
    assert body_fail["reason"] == "missing_api_key"

    # 2. Success + SQLite cache hit (ta and ta-en share ta-IN cache)
    tr_calls = 0
    tts_calls = 0

    def fake_translate(text: str, lang: str) -> str:
        nonlocal tr_calls
        tr_calls += 1
        return "இந்தப் படி சமமானதல்ல. 2x = 6 சரிபார்க்கவும்."

    def fake_tts(text: str, lang: str) -> bytes:
        nonlocal tts_calls
        tts_calls += 1
        return b"RIFFfakewav"

    monkeypatch.setattr(sarvam, "translate", fake_translate)
    monkeypatch.setattr(sarvam, "tts", fake_tts)

    r1 = client.post("/api/feedback-audio", json={"text": "Not equivalent 2x = 6.", "language": "ta"})
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["translated_text"] == "இந்தப் படி சமமானதல்ல. 2x = 6 சரிபார்க்கவும்."
    assert base64.b64decode(b1["audio_base64"]) == b"RIFFfakewav"
    assert b1["mime"] == "audio/wav"
    assert b1["cached"] is False
    assert tr_calls == 1 and tts_calls == 1

    # Second call (even as ta-en) hits SQLite cache without calling Sarvam again
    r2 = client.post("/api/feedback-audio", json={"text": "Not equivalent 2x = 6.", "language": "ta-en"})
    assert r2.status_code == 200
    b2 = r2.json()
    assert b2["cached"] is True
    assert b2["audio_base64"] == b1["audio_base64"]
    assert tr_calls == 1 and tts_calls == 1

    # English skips translate and only calls tts
    r_en = client.post("/api/feedback-audio", json={"text": "Verified.", "language": "en"})
    assert r_en.status_code == 200
    assert r_en.json()["translated_text"] == "Verified."
    assert tr_calls == 1 and tts_calls == 2
