"""Evaluate recorded clips; requires ffmpeg plus the selected optional ASR engine."""

from __future__ import annotations

import argparse
import csv
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import asr
from app.parser import parse_utterance


def word_errors(reference: list[str], hypothesis: list[str]) -> int:
    previous = list(range(len(hypothesis) + 1))
    for row, expected in enumerate(reference, 1):
        current = [row]
        for column, actual in enumerate(hypothesis, 1):
            current.append(min(
                current[-1] + 1,
                previous[column] + 1,
                previous[column - 1] + (expected != actual),
            ))
        previous = current
    return previous[-1]


def words(text: str) -> list[str]:
    return re.findall(r"\w+", text.lower(), flags=re.UNICODE)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="teacher-exported speech dataset ZIP")
    parser.add_argument("--engine", choices=("whisper", "indic", "vosk"), required=True)
    args = parser.parse_args()
    if not args.archive.is_file():
        parser.error(f"dataset archive not found: {args.archive}")
    os.environ["ASR_ENGINE"] = args.engine
    totals: dict[tuple[str, str], dict[str, int | set[str]]] = defaultdict(
        lambda: {"errors": 0, "reference_words": 0, "parsed": 0, "count": 0, "speakers": set()}
    )
    with zipfile.ZipFile(args.archive) as archive:
        rows = list(csv.DictReader(archive.read("labels.csv").decode("utf-8-sig").splitlines()))
        if not rows:
            print("No recordings are available; no audio accuracy can be measured.")
            return 0
        with tempfile.TemporaryDirectory(prefix="meikanakku-eval-") as work:
            for row in rows:
                target = Path(work) / "clip.wav"
                source_bytes = archive.read(row["file"])
                with tempfile.NamedTemporaryFile(suffix=Path(row["file"]).suffix) as source:
                    source.write(source_bytes)
                    source.flush()
                    result = subprocess.run(
                        ["ffmpeg", "-v", "error", "-y", "-i", source.name, "-ar", "16000", "-ac", "1",
                         "-sample_fmt", "s16", str(target)],
                        capture_output=True, text=True,
                    )
                if result.returncode:
                    raise RuntimeError(f"ffmpeg conversion failed for {row['file']}: {result.stderr.strip()}")
                transcript = asr.transcribe_bytes(target.read_bytes(), ".wav", row["language"]).text
                reference_tokens = words(row["reference_text"])
                key = (row["language"], row["condition"])
                stats = totals[key]
                stats["errors"] = int(stats["errors"]) + word_errors(reference_tokens, words(transcript))
                stats["reference_words"] = int(stats["reference_words"]) + len(reference_tokens)
                parsed = parse_utterance(transcript)
                stats["parsed"] = int(stats["parsed"]) + int(
                    parsed.kind == "equation" and parsed.expression_sym == row["expected_expression"]
                )
                stats["count"] = int(stats["count"]) + 1
                speakers = stats["speakers"]
                assert isinstance(speakers, set)
                speakers.add(row["speaker_id"])
    print(f"Recorded-audio evaluation · {args.engine} · {len(rows)} clips")
    print("language | condition | speakers | clips | WER | parse accuracy")
    for (language, condition), stats in sorted(totals.items()):
        count = int(stats["count"])
        ref_words = int(stats["reference_words"])
        wer = int(stats["errors"]) / ref_words if ref_words else 0
        accuracy = int(stats["parsed"]) / count if count else 0
        speakers = stats["speakers"]
        assert isinstance(speakers, set)
        print(f"{language} | {condition} | {len(speakers)} | {count} | {wer:.1%} | {accuracy:.1%}")
    print("Noise condition is participant-labelled; this report does not measure sound pressure.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (asr.AsrUnavailable, RuntimeError) as exc:
        print(f"Benchmark could not run: {exc}", file=sys.stderr)
        raise SystemExit(2) from exc
