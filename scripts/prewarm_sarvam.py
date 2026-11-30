"""Pre-warm Sarvam translation and TTS cache for the demo scenario in Tamil and Hindi.

Run from the repo root with SARVAM_API_KEY set:
  python scripts/prewarm_sarvam.py
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app import feedback as fb  # noqa: E402
from app.main import get_or_create_feedback_audio  # noqa: E402


def demo_phrases() -> list[tuple[str, str]]:
    """Return (text, target_language) pairs for the 2x + 4 = 10 demo scenario."""
    en_phrases = [
        fb.say("verified", "en", expr=fb.spoken_expr("2x = 6", "en")),
        fb.say("verified", "en", expr="2x = 6"),
        fb.say("solved", "en", expr=fb.spoken_expr("x = 3", "en")),
        fb.say("solved", "en", expr="x = 3"),
        fb.say("inv_one_side_only", "en"),
        fb.say("inv_arithmetic_error", "en"),
        fb.say("inv_sign_error", "en"),
        fb.say("inv_not_equivalent", "en"),
        fb.say("warn_no_progress", "en"),
    ]
    pairs: list[tuple[str, str]] = []
    for lang in ("ta", "hi"):
        for text in en_phrases:
            pairs.append((text, lang))
        # Also warm native feedback.py strings when session language is ta or hi directly
        pairs.append((fb.say("verified", lang, expr=fb.spoken_expr("2x = 6", lang)), lang))
        pairs.append((fb.say("solved", lang, expr=fb.spoken_expr("x = 3", lang)), lang))
        for key in ("inv_one_side_only", "inv_arithmetic_error", "inv_sign_error", "inv_not_equivalent", "warn_no_progress"):
            pairs.append((fb.say(key, lang), lang))
    return pairs


def main() -> int:
    parser = argparse.ArgumentParser(description="Pre-warm Sarvam feedback audio cache in SQLite.")
    parser.add_argument("--dry-run", action="store_true", help="Print phrases without calling Sarvam APIs.")
    args = parser.parse_args()

    pairs = demo_phrases()
    if args.dry_run:
        for text, lang in pairs:
            print(f"[{lang}] {text}")
        print(f"Total: {len(pairs)} phrases")
        return 0

    if not os.getenv("SARVAM_API_KEY", "").strip():
        print("Error: SARVAM_API_KEY is not set.", file=sys.stderr)
        return 1

    ok = 0
    for text, lang in pairs:
        res = get_or_create_feedback_audio(text, lang)  # type: ignore[arg-type]
        if res["audio_base64"]:
            status = "cached" if res["cached"] else "warmed"
            ok += 1
        else:
            status = f"failed ({res['reason']})"
        print(f"[{lang}] {status}: {text[:60]}")

    print(f"Done: {ok}/{len(pairs)} entries ready in cache.")
    return 0 if ok == len(pairs) else 2


if __name__ == "__main__":
    raise SystemExit(main())
