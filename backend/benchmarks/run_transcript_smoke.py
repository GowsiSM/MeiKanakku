"""Run deterministic parser fixtures; this is not an audio/ASR accuracy benchmark."""
from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.parser import parse_utterance
from app.transcript_corpus import generated_transcripts


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--dataset",
        type=Path,
        default=Path(__file__).with_name("transcript_smoke.jsonl"),
    )
    args = parser.parse_args()
    scores: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    failures = []
    rows = [
        json.loads(line)
        for line in args.dataset.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    rows.extend(generated_transcripts())
    for line_number, row in enumerate(rows, 1):
        result = parse_utterance(row["text"])
        passed = result.kind == row["kind"]
        if row["kind"] == "equation":
            passed = passed and result.expression_sym == row["expression"]
        elif row["kind"] == "expression":
            passed = passed and result.kind == "expression"
        elif row["kind"] == "operation":
            passed = passed and (result.operation or {}).get("op") == row["operation"]
        scores[row["language"]][0] += int(passed)
        scores[row["language"]][1] += 1
        if not passed:
            failures.append((line_number, row["language"], row["text"], result.to_dict()))
    print("Synthetic text parser benchmark (not real-speech ASR accuracy)")
    for language in sorted(scores):
        good, total = scores[language]
        print(f"{language:>5}: {good}/{total} ({100 * good / total:.1f}%)")
    for line_number, language, text, result in failures:
        print(f"FAIL line {line_number} [{language}] {text!r}: {result}", file=sys.stderr)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
