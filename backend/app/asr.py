"""Speech recognition adapter layer.

The API accepts either:
  * text already recognised in the browser (Web Speech API) or typed, or
  * an audio blob, routed to a pluggable engine chosen by ASR_ENGINE.

Engines are imported lazily so the base install stays small. Every engine
returns the same AsrResult, and the raw text is stored immutably.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from typing import Protocol


@dataclass
class AsrResult:
    text: str
    engine: str
    confidence: float | None = None
    language: str | None = None


class AsrUnavailable(RuntimeError):
    pass


class Engine(Protocol):
    name: str

    def transcribe(self, path: str, language: str) -> AsrResult: ...


class MockEngine:
    """Deterministic engine for demos and tests: ASR_MOCK_TEXT or a fixed phrase."""
    name = "mock"

    def transcribe(self, path: str, language: str) -> AsrResult:
        return AsrResult(os.getenv("ASR_MOCK_TEXT", "two x plus four equals ten"), self.name, 0.5, language)


class WhisperEngine:
    """English (and fallback) ASR via faster-whisper. pip install faster-whisper"""
    name = "whisper"
    _model = None

    def transcribe(self, path: str, language: str) -> AsrResult:
        try:
            from faster_whisper import WhisperModel  # type: ignore
        except ImportError as exc:
            raise AsrUnavailable("faster-whisper is not installed") from exc
        if WhisperEngine._model is None:
            WhisperEngine._model = WhisperModel(os.getenv("WHISPER_MODEL", "small"), compute_type="int8")
        lang = {"en": "en", "ta": "ta", "hi": "hi"}.get(language)  # ta-en -> auto-detect
        segments, info = WhisperEngine._model.transcribe(path, language=lang, beam_size=5)
        text = " ".join(s.text.strip() for s in segments)
        return AsrResult(text, self.name, float(info.language_probability), info.language)


class IndicConformerEngine:
    """Tamil/Hindi via AI4Bharat IndicConformer. Needs transformers + torch + HF access.

    Model id is configurable with INDIC_MODEL_ID. The exact loading call is kept
    in one place here so it can be adjusted to the released checkpoint.
    """
    name = "indic-conformer"
    _model = None

    def transcribe(self, path: str, language: str) -> AsrResult:
        try:
            import torch  # type: ignore
            import torchaudio  # type: ignore
            from transformers import AutoModel  # type: ignore
        except ImportError as exc:
            raise AsrUnavailable("transformers/torch/torchaudio not installed") from exc
        if IndicConformerEngine._model is None:
            model_id = os.getenv("INDIC_MODEL_ID", "ai4bharat/indic-conformer-600m-multilingual")
            IndicConformerEngine._model = AutoModel.from_pretrained(model_id, trust_remote_code=True)
        wav, sr = torchaudio.load(path)
        wav = torch.mean(wav, dim=0, keepdim=True)
        if sr != 16000:
            wav = torchaudio.transforms.Resample(sr, 16000)(wav)
        code = "hi" if language == "hi" else "ta"
        text = IndicConformerEngine._model(wav, code, "ctc")
        return AsrResult(str(text).strip(), self.name, None, code)


_SARVAM_SUPPORTED_EXTS = {
    ".wav", ".mp3", ".aac", ".aiff", ".ogg", ".opus", ".flac", ".mp4", ".m4a", ".amr", ".wma", ".webm",
}


class SarvamEngine:
    """Tamil/Tanglish/Hindi/English ASR via Sarvam Saaras REST API."""
    name = "sarvam"

    def transcribe(self, path: str, language: str) -> AsrResult:
        from . import sarvam

        ext = os.path.splitext(path)[1].lower()
        converted_path: str | None = None
        target = path
        if ext and ext not in _SARVAM_SUPPORTED_EXTS and shutil.which("ffmpeg"):
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
                converted_path = tmp.name
            try:
                subprocess.run(
                    ["ffmpeg", "-y", "-i", path, "-ar", "16000", "-ac", "1", converted_path],
                    check=True,
                    capture_output=True,
                )
                target = converted_path
            except Exception:
                target = path
        try:
            return sarvam.transcribe(target, language)
        except sarvam.SarvamUnavailable as exc:
            raise AsrUnavailable(str(exc)) from exc
        finally:
            if converted_path:
                try:
                    os.unlink(converted_path)
                except OSError:
                    pass


def get_engine(language: str) -> Engine:
    choice = os.getenv("ASR_ENGINE", "mock").lower()
    if choice == "mock":
        return MockEngine()
    if choice == "whisper":
        return WhisperEngine()
    if choice == "indic":
        return WhisperEngine() if language == "en" else IndicConformerEngine()
    if choice == "auto":  # English -> Whisper, Tamil/Tanglish/Hindi -> IndicConformer
        return WhisperEngine() if language == "en" else IndicConformerEngine()
    if choice == "sarvam":
        return SarvamEngine()
    raise AsrUnavailable(f"unknown ASR_ENGINE {choice!r}")


def transcribe_bytes(data: bytes, suffix: str, language: str) -> AsrResult:
    engine = get_engine(language)
    with tempfile.NamedTemporaryFile(suffix=suffix or ".webm", delete=False) as f:
        f.write(data)
        path = f.name
    try:
        return engine.transcribe(path, language)
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
