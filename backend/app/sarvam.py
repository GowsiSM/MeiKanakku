"""Minimal Sarvam AI REST client (Saaras STT, Sarvam-Translate, Bulbul TTS).

Uses httpx with 15s timeouts and one retry on 5xx or timeout.
Never logs API keys.
"""
from __future__ import annotations

import base64
import os
import re
from typing import Any

import httpx

from .asr import AsrResult

DEFAULT_BASE_URL = "https://api.sarvam.ai"
DEFAULT_TIMEOUT = 15.0
MAX_TTS_CHARS = 2500

LANG_MAP: dict[str, str] = {
    "en": "en-IN",
    "ta": "ta-IN",
    "hi": "hi-IN",
    "ta-en": "ta-IN",
}

MIME_BY_EXT: dict[str, str] = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".opus": "audio/opus",
    ".webm": "audio/webm",
    ".flac": "audio/flac",
    ".aac": "audio/aac",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
}

_TERM = r"(?:\d+(?:\.\d+)?(?:\s*[a-zA-Z]|\s*\([^()=]+\))?(?:\^\d+)?|[a-zA-Z](?:\^\d+)?|\([^()=]+\))"
_OP = r"[+\-−*×/÷^]"
_SIDE = rf"[+\-−]?\s*{_TERM}(?:\s*{_OP}\s*{_TERM})*"
_EQ_PATTERN = rf"(?<![A-Za-z0-9_]){_SIDE}\s*=\s*{_SIDE}(?![A-Za-z0-9_])"
_ALG_PATTERN = (
    r"(?<![A-Za-z0-9_])"
    r"(?:\d+(?:\.\d+)?\s*[a-zA-Z](?:\^\d+)?|[a-zA-Z]\^\d+|\d+(?:\.\d+)?\s*/\s*\d+(?:\.\d+)?)"
    r"(?![A-Za-z0-9_])"
)
_VAR_PATTERN = r"(?<![A-Za-z0-9_])[xyzbcnm](?![A-Za-z0-9_])"
_NUM_PATTERN = r"(?<![A-Za-z0-9_.])\d+(?:\.\d+)?(?![A-Za-z0-9_.])"
_MATH_TOKEN_RE = re.compile(f"(?:{_EQ_PATTERN})|(?:{_ALG_PATTERN})|(?:{_VAR_PATTERN})|(?:{_NUM_PATTERN})")
_PLACEHOLDER_RE = re.compile(r"\{\{\s*EQ\s*(\d+)\s*\}\}", re.IGNORECASE)


class SarvamUnavailable(RuntimeError):
    def __init__(self, message: str, reason: str = "sarvam_unavailable"):
        super().__init__(message)
        self.reason = reason


def map_language(lang: str) -> str:
    if lang in LANG_MAP:
        return LANG_MAP[lang]
    if lang in ("en-IN", "ta-IN", "hi-IN"):
        return lang
    return "en-IN"


def detect_script_language(text: str) -> str:
    if re.search(r"[\u0B80-\u0BFF]", text):
        return "ta-IN"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi-IN"
    return "en-IN"


def protect_math_tokens(text: str) -> tuple[str, dict[str, str]]:
    """Replace equations and math tokens with {{EQ1}}, {{EQ2}}, ... before translation."""
    tokens: dict[str, str] = {}

    def _repl(match: re.Match[str]) -> str:
        idx = str(len(tokens) + 1)
        tokens[idx] = match.group(0)
        return f"{{{{EQ{idx}}}}}"

    masked = _MATH_TOKEN_RE.sub(_repl, text)
    return masked, tokens


def restore_math_tokens(text: str, tokens: dict[str, str]) -> str:
    """Restore {{EQn}} placeholders back to their original math tokens."""
    if not tokens:
        return text
    return _PLACEHOLDER_RE.sub(lambda m: tokens.get(m.group(1), m.group(0)), text)


def _api_key() -> str:
    key = os.getenv("SARVAM_API_KEY", "").strip()
    if not key:
        raise SarvamUnavailable("SARVAM_API_KEY is not configured", reason="missing_api_key")
    return key


def _base_url() -> str:
    return (os.getenv("SARVAM_BASE_URL", DEFAULT_BASE_URL) or DEFAULT_BASE_URL).rstrip("/")


def _post_with_retry(
    path: str,
    *,
    client: httpx.Client | None = None,
    **kwargs: Any,
) -> dict[str, Any]:
    key = _api_key()
    url = f"{_base_url()}{path}"
    headers = {"api-subscription-key": key}
    own_client = client is None
    http = client or httpx.Client(timeout=DEFAULT_TIMEOUT)
    try:
        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                resp = http.post(url, headers=headers, **kwargs)
            except httpx.TimeoutException as exc:
                last_exc = exc
                if attempt == 0:
                    continue
                raise SarvamUnavailable("Sarvam API request timed out", reason="timeout") from exc
            except httpx.RequestError as exc:
                raise SarvamUnavailable(
                    f"Sarvam network error ({type(exc).__name__})",
                    reason="network_error",
                ) from exc

            if 500 <= resp.status_code < 600:
                if attempt == 0:
                    continue
                raise SarvamUnavailable(
                    f"Sarvam API returned {resp.status_code}",
                    reason="server_error",
                )
            if resp.status_code >= 400:
                raise SarvamUnavailable(
                    f"Sarvam API error ({resp.status_code})",
                    reason=f"http_{resp.status_code}",
                )
            try:
                data = resp.json()
            except ValueError as exc:
                raise SarvamUnavailable("Invalid JSON from Sarvam API", reason="invalid_response") from exc
            if not isinstance(data, dict):
                raise SarvamUnavailable("Unexpected payload from Sarvam API", reason="invalid_response")
            return data
        raise SarvamUnavailable("Sarvam API request failed", reason="timeout") from last_exc
    finally:
        if own_client:
            http.close()


def transcribe(path: str, language: str, *, client: httpx.Client | None = None) -> AsrResult:
    """Transcribe audio file using Sarvam Saaras REST API."""
    ext = os.path.splitext(path)[1].lower() or ".webm"
    mime = MIME_BY_EXT.get(ext, "application/octet-stream")
    filename = os.path.basename(path) or f"audio{ext}"
    model = os.getenv("SARVAM_STT_MODEL", "").strip() or "saaras:v4"
    mode = os.getenv("SARVAM_STT_MODE", "").strip() or ("transcribe" if language == "en" else "codemix")
    lang_code = map_language(language)

    with open(path, "rb") as fh:
        audio_bytes = fh.read()

    payload = _post_with_retry(
        "/speech-to-text",
        client=client,
        files={"file": (filename, audio_bytes, mime)},
        data={
            "model": model,
            "mode": mode,
            "language_code": lang_code,
        },
    )
    transcript = payload.get("transcript")
    if not isinstance(transcript, str):
        raise SarvamUnavailable("Missing transcript in Sarvam STT response", reason="invalid_response")

    prob = payload.get("language_probability")
    confidence = float(prob) if isinstance(prob, (int, float)) else None
    detected_lang = payload.get("language_code") or lang_code
    return AsrResult(
        text=transcript.strip(),
        engine="sarvam",
        confidence=confidence,
        language=str(detected_lang) if detected_lang else None,
    )


def translate(
    text: str,
    target_lang: str,
    *,
    source_lang: str | None = None,
    client: httpx.Client | None = None,
) -> str:
    """Translate text to target_lang using Sarvam-Translate while preserving math tokens."""
    clean = (text or "").strip()
    if not clean:
        return text
    target_code = map_language(target_lang)
    source_code = map_language(source_lang) if source_lang else detect_script_language(clean)
    if source_code == target_code:
        return text

    masked, tokens = protect_math_tokens(clean)
    model = os.getenv("SARVAM_TRANSLATE_MODEL", "").strip() or "sarvam-translate:v1"
    payload = _post_with_retry(
        "/translate",
        client=client,
        json={
            "input": masked[:2000],
            "source_language_code": source_code,
            "target_language_code": target_code,
            "model": model,
            "numerals_format": "international",
        },
    )
    translated = payload.get("translated_text")
    if not isinstance(translated, str):
        raise SarvamUnavailable("Missing translated_text in Sarvam response", reason="invalid_response")
    return restore_math_tokens(translated, tokens)


def tts(text: str, lang: str, *, client: httpx.Client | None = None) -> bytes:
    """Synthesize speech with Sarvam Bulbul TTS and return decoded WAV audio bytes."""
    clean = (text or "").strip()[:MAX_TTS_CHARS]
    if not clean:
        raise SarvamUnavailable("Empty text for TTS", reason="empty_text")

    lang_code = map_language(lang)
    model = os.getenv("SARVAM_TTS_MODEL", "").strip() or "bulbul:v3"
    speaker = os.getenv("SARVAM_TTS_SPEAKER", "").strip()
    sample_rate = int(os.getenv("SARVAM_TTS_SAMPLE_RATE", "24000") or "24000")

    body: dict[str, Any] = {
        "text": clean,
        "language_code": lang_code,
        "model": model,
        "speech_sample_rate": sample_rate,
        "enable_preprocessing": True,
    }
    if speaker:
        body["speaker"] = speaker
    elif model == "bulbul:v3":
        body["speaker"] = "shubh"

    payload = _post_with_retry("/text-to-speech", client=client, json=body)
    audios = payload.get("audios")
    if not isinstance(audios, list) or not audios or not isinstance(audios[0], str):
        raise SarvamUnavailable("Missing audio in Sarvam TTS response", reason="invalid_response")
    try:
        return base64.b64decode(audios[0])
    except Exception as exc:
        raise SarvamUnavailable("Invalid base64 audio from Sarvam TTS", reason="invalid_response") from exc
