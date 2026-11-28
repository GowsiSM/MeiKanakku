"""Deterministic generated text fixtures; these are not speech recordings."""

from __future__ import annotations

from itertools import product

NUMBER_WORDS = {
    "en": ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"],
    "ta-en": ["onru", "rendu", "moonu", "naalu", "anju", "aaru", "ezhu", "ettu", "onbathu", "pathu"],
    "ta": ["ஒன்று", "இரண்டு", "மூன்று", "நான்கு", "ஐந்து", "ஆறு", "ஏழு", "எட்டு", "ஒன்பது", "பத்து"],
    "hi": ["एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस"],
}


def generated_transcripts() -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    for language, words in NUMBER_WORDS.items():
        for index, (coefficient, constant) in enumerate(product(range(1, 11), repeat=2)):
            rhs = ((coefficient + constant - 1) % 10) + 1
            left = words[coefficient - 1]
            addend = words[constant - 1]
            if language == "ta-en" and index % 10 == 3:
                addend = "nalu"
            rows.append({
                "language": language,
                "text": f"{left} x plus {addend} equals {words[rhs - 1]}",
                "kind": "equation",
                "expression": f"{coefficient}*x+{constant} = {rhs}",
            })
        rows.extend([
            {"language": language, "text": "x equals", "kind": "unknown"},
            {"language": language, "text": "x plus", "kind": "expression"},
        ])
    return rows
