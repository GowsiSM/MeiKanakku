"""Tamil / Tanglish / English / Hindi mathematical vocabulary.

Every language normalises into the same internal token kinds, so the parser
itself is language independent. Extend these tables to add vocabulary; no
parser change is needed.
"""
from __future__ import annotations

NUMBER_WORDS: dict[str, int] = {}
TANGLISH_WORDS = {
    "poojyam", "pujyam", "puujiyam", "onru", "ondru", "onnu", "onu", "rendu",
    "irandu", "randu", "moonu", "moondru", "mundru", "naalu", "nalu", "nallu",
    "nala", "nangu", "anju", "aindhu", "ainthu", "aaru", "aru", "ezhu", "ettu",
    "onbathu", "ombadhu", "pathu", "patthu", "pathinonu", "pannendu", "pathimoonu",
    "pathinaalu", "pathinanju", "pathinaaru", "pathinezhu", "pathinettu",
    "pathonbathu", "irubathu", "irupathu", "muppathu", "naarpathu", "aimbathu",
    "arubathu", "ezhubathu", "enbathu", "thonnooru", "nooru", "kootu", "kooti",
    "kootungal", "kootunga", "koottu", "kazhi", "kazhikka", "kazhikkavum", "kali",
    "perukku", "perukkavum", "vaguthu", "vaguka", "pakkam", "pakkamum", "samam",
    "aagum", "eks", "wai", "zed",
}
HINDI_LATIN_WORDS = {
    "shunya", "ek", "do", "teen", "chaar", "char", "paanch", "panch", "chhe",
    "chhah", "cheh", "saat", "aath", "nau", "dus", "das", "gyarah", "barah",
    "terah", "chaudah", "pandrah", "solah", "satrah", "atharah", "unnis", "bees",
    "tees", "chalis", "pachas", "saath", "sattar", "assi", "nabbe", "sau", "jod",
    "jodo", "ghatao", "ghata", "ghataao", "guna", "gunaa", "bhaag", "dono",
    "taraf", "barabar",
}


def _n(value: int, *words: str) -> None:
    for w in words:
        NUMBER_WORDS[w.lower()] = value


_n(0, "zero", "poojyam", "pujyam", "puujiyam", "shunya", "பூஜ்யம்", "ஜீரோ", "शून्य")
_n(1, "one", "onru", "ondru", "onnu", "onu", "ஒன்று", "ஒண்ணு", "ek", "एक")
_n(2, "two", "rendu", "irandu", "randu", "ரெண்டு", "இரண்டு", "do", "दो")
_n(3, "three", "moonu", "moondru", "mundru", "மூணு", "மூன்று", "teen", "तीन")
_n(4, "four", "naalu", "nalu", "nallu", "nala", "nangu", "நாலு", "நான்கு", "chaar", "char", "चार")
_n(5, "five", "anju", "aindhu", "ainthu", "அஞ்சு", "ஐந்து", "paanch", "panch", "पाँच", "पांच")
_n(6, "six", "aaru", "aru", "ஆறு", "chhe", "chhah", "cheh", "छह", "छः")
_n(7, "seven", "ezhu", "ஏழு", "saat", "सात")
_n(8, "eight", "ettu", "எட்டு", "aath", "आठ")
_n(9, "nine", "onbathu", "ombadhu", "ஒன்பது", "nau", "नौ")
_n(10, "ten", "pathu", "patthu", "பத்து", "dus", "das", "दस")
_n(11, "eleven", "pathinonu", "gyarah", "ग्यारह")
_n(12, "twelve", "pannendu", "barah", "बारह")
_n(13, "thirteen", "pathimoonu", "terah", "तेरह")
_n(14, "fourteen", "pathinaalu", "chaudah", "பதினான்கு", "பதினாலு", "चौदह")
_n(15, "fifteen", "pathinanju", "pandrah", "पंद्रह")
_n(16, "sixteen", "pathinaaru", "solah", "सोलह")
_n(17, "seventeen", "pathinezhu", "satrah", "सत्रह")
_n(18, "eighteen", "pathinettu", "atharah", "अठारह")
_n(19, "nineteen", "pathonbathu", "unnis", "उन्नीस")
_n(20, "twenty", "irubathu", "irupathu", "இருபது", "bees", "बीस")
_n(30, "thirty", "muppathu", "tees", "तीस")
_n(40, "forty", "naarpathu", "chalis", "चालीस")
_n(50, "fifty", "aimbathu", "pachas", "पचास")
_n(60, "sixty", "arubathu", "saath", "साठ")
_n(70, "seventy", "ezhubathu", "sattar", "सत्तर")
_n(80, "eighty", "enbathu", "assi", "अस्सी")
_n(90, "ninety", "thonnooru", "nabbe", "नब्बे")
_n(100, "hundred", "nooru", "நூறு", "sau", "सौ")

# word -> (operation kind, is_imperative_verb)
OP_WORDS: dict[str, tuple[str, bool]] = {}


def _op(kind: str, verb: bool, *words: str) -> None:
    for w in words:
        OP_WORDS[w.lower()] = (kind, verb)


_op("add", False, "plus", "பிளஸ்", "kootu", "kooti", "jod", "प्लस", "जोड़")
_op("add", True, "add", "kootungal", "kootunga", "koottu", "jodo", "जोड़ो")
_op("sub", False, "minus", "மைனஸ்", "माइनस")
_op("sub", True, "subtract", "kazhi", "kazhikka", "kazhikkavum", "kali", "கழி", "கழிக்க", "ghatao", "ghata", "ghataao", "घटाओ")
_op("mul", False, "times", "into", "guna", "gunaa", "multiplied", "गुणा")
_op("mul", True, "multiply", "perukku", "perukkavum", "பெருக்கு", "பெருக்க")
_op("div", False, "over", "divided", "bhaag", "भाग", "vaguthu", "வகுத்து")
_op("div", True, "divide", "vaguka", "வகு", "வகுக்க", "pirikka")

EQ_WORDS = {"equals", "equal", "samam", "சமம்", "barabar", "बराबर", "aagum", "ஆகும்"}
SIDE_WORDS = {
    "both", "sides", "side", "dono", "दोनों", "taraf", "तरफ", "tarah",
    "pakkam", "pakkamum", "பக்கம்", "பக்கமும்",
}
TWO_WORDS = {"two", "irandu", "rendu", "இரண்டு", "ரெண்டு"}
PAKKAM_WORDS = {"pakkam", "pakkamum", "பக்கம்", "பக்கமும்"}
POW_WORDS = {
    "squared": 2, "square": 2, "varga": 2, "வர்க்கம்": 2, "वर्ग": 2,
    "cubed": 3, "cube": 3,
}
OPEN_WORDS = {"open"}
CLOSE_WORDS = {"close"}
VAR_WORDS = {
    "x": "x", "eks": "x", "ex": "x", "எக்ஸ்": "x", "एक्स": "x",
    "y": "y", "wai": "y", "வை": "y", "वाई": "y",
    "z": "z", "zed": "z", "இசட்": "z", "ज़ेड": "z",
    "b": "b", "c": "c", "n": "n", "m": "m",
}
FILLERS = {
    "the", "a", "an", "um", "uh", "hmm", "please", "from", "to", "by", "of", "on",
    "with", "and", "that", "so", "then", "is", "se", "ko", "karo", "kar", "ab", "phir",
    "panni", "pannunga", "pannu", "seiyyavum", "ippo", "bracket", "brackets", "பிராக்கெட்",
    "ka", "ki", "mein",
}

YES_WORDS = {
    "yes", "yeah", "yep", "correct", "right", "sari", "aam", "ama", "ஆம்", "ஆமாம்", "சரி",
    "haan", "han", "हाँ", "हां", "theek", "thik", "ठीक",
}
NO_WORDS = {
    "no", "nope", "wrong", "illa", "illai", "இல்லை", "இல்ல", "nahi", "nahin", "नहीं", "galat", "गलत",
}

PRACTICE_PROBLEMS = [
    {"id": "p1", "topic": "Algebra", "title": "Two-step equation", "expression": "2x + 4 = 10",
     "spoken": {"en": "Two x plus four equals ten", "ta-en": "Rendu x plus naalu equals pathu",
                "ta": "ரெண்டு எக்ஸ் பிளஸ் நாலு சமம் பத்து", "hi": "Do x plus chaar barabar dus"}},
    {"id": "p2", "topic": "Algebra", "title": "Subtract then divide", "expression": "3x - 5 = 7",
     "spoken": {"en": "Three x minus five equals seven", "ta-en": "Moonu x minus anju equals ezhu",
                "ta": "மூணு எக்ஸ் மைனஸ் அஞ்சு சமம் ஏழு", "hi": "Teen x minus paanch barabar saat"}},
    {"id": "p3", "topic": "Algebra", "title": "Variable on both sides", "expression": "5x + 2 = 3x + 10",
     "spoken": {"en": "Five x plus two equals three x plus ten", "ta-en": "Anju x plus rendu equals moonu x plus pathu",
                "ta": "அஞ்சு எக்ஸ் பிளஸ் ரெண்டு சமம் மூணு எக்ஸ் பிளஸ் பத்து", "hi": "Paanch x plus do barabar teen x plus dus"}},
    {"id": "p4", "topic": "Arithmetic", "title": "Brackets", "expression": "2(x + 3) = 14",
     "spoken": {"en": "Two open x plus three close equals fourteen", "ta-en": "Rendu open x plus moonu close equals pathinaalu",
                "ta": "ரெண்டு open x பிளஸ் மூணு close சமம் பதினாலு", "hi": "Do open x plus teen close barabar chaudah"}},
]
