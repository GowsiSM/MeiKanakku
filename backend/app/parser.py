"""Language-independent spoken-maths parser.

Tamil, Tanglish, English and Hindi words are normalised into token kinds
(NUM, VAR, OP, EQ, ...), then a small recursive pass builds both a SymPy-safe
string and a faithful display string. Anything the parser is unsure about is
reported in `uncertain`, `unknown_tokens` or `notes` so the UI must ask the
student to confirm before any verification happens.
"""
from __future__ import annotations

import re
from difflib import get_close_matches
from dataclasses import dataclass, field
from typing import Any, Callable

from . import lexicon as L
from .verifier import MathParseError, parse_equation

try:  # constrained word correction; optional
    from rapidfuzz import fuzz, process
except Exception:  # pragma: no cover
    fuzz = process = None

TOKEN_RE = re.compile(r"\d+(?:\.\d+)?|[A-Za-z]+|[஀-௿]+|[ऀ-ॿ]+|[+\-*/=()^×÷−]")
SYMBOLS = {
    "+": ("OP", ("add", False)), "-": ("OP", ("sub", False)), "−": ("OP", ("sub", False)),
    "*": ("OP", ("mul", False)), "×": ("OP", ("mul", False)),
    "/": ("OP", ("div", False)), "÷": ("OP", ("div", False)),
    "=": ("EQ", None), "(": ("LP", None), ")": ("RP", None), "^": ("CARET", None),
}
OP_SYM = {"add": "+", "sub": "-", "mul": "*", "div": "/"}
OP_DISPLAY = {"add": " + ", "sub": " − ", "mul": " × ", "div": " ÷ "}
VAR_LETTERS = set("xyzbcnm")
FUZZY_VOCAB = sorted({w for table in (L.NUMBER_WORDS, L.OP_WORDS, L.EQ_WORDS, L.POW_WORDS)
                      for w in table if w.isascii() and len(w) >= 4})


@dataclass
class Tok:
    kind: str
    value: Any = None
    raw: str = ""
    from_word: bool = False


@dataclass
class ParseResult:
    kind: str = "unknown"            # equation | operation | claimed_step | expression | unknown
    expression_sym: str | None = None
    expression_display: str | None = None
    operation: dict | None = None
    uncertain: list[dict] = field(default_factory=list)
    unknown_tokens: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    confidence: float = 0.0
    tokens: list[str] = field(default_factory=list)
    token_details: list[dict[str, Any]] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return self.kind in ("equation", "operation")

    @property
    def needs_attention(self) -> bool:
        return bool(self.uncertain or self.unknown_tokens or self.notes)

    def to_dict(self) -> dict:
        return {
            "kind": self.kind, "ok": self.ok, "expression_sym": self.expression_sym,
            "expression_display": self.expression_display, "operation": self.operation,
            "uncertain": self.uncertain, "unknown_tokens": self.unknown_tokens,
            "notes": self.notes,             "confidence": round(self.confidence, 2),
            "needs_attention": self.needs_attention, "tokens": self.tokens,
            "token_details": self.token_details,
        }


HypothesisValidator = Callable[[ParseResult], bool]


def _lookup(w: str) -> Tok | None:
    if w in L.NUMBER_WORDS:
        return Tok("NUM", L.NUMBER_WORDS[w], w, True)
    if w in L.OP_WORDS:
        return Tok("OP", L.OP_WORDS[w], w)
    if w in L.EQ_WORDS:
        return Tok("EQ", None, w)
    if w in L.SIDE_WORDS:
        return Tok("SIDE", None, w)
    if w in L.POW_WORDS:
        return Tok("POW", L.POW_WORDS[w], w)
    if w in L.VAR_WORDS:
        return Tok("VAR", L.VAR_WORDS[w], w)
    if w in L.OPEN_WORDS:
        return Tok("LP", None, w)
    if w in L.CLOSE_WORDS:
        return Tok("RP", None, w)
    if w in L.FILLERS:
        return Tok("FILL", None, w)
    return None


def tokenize(text: str) -> tuple[list[Tok], list[dict], list[str]]:
    raws = TOKEN_RE.findall(text.lower())
    toks: list[Tok] = []
    uncertain: list[dict] = []
    unknown: list[str] = []
    i = 0
    while i < len(raws):
        w = raws[i]
        if w in L.TWO_WORDS and i + 1 < len(raws) and raws[i + 1] in L.PAKKAM_WORDS:
            toks.append(Tok("SIDE", None, w))  # "irandu pakkamum" = both sides, not the number 2
            i += 2
            continue
        if re.fullmatch(r"\d+(?:\.\d+)?", w):
            v = float(w) if "." in w else int(w)
            toks.append(Tok("NUM", v, w, False))
        elif w in SYMBOLS:
            kind, val = SYMBOLS[w]
            toks.append(Tok(kind, val, w))
        else:
            t = _lookup(w)
            if t is None and len(w) == 1 and w in VAR_LETTERS:
                t = Tok("VAR", w, w)
            if t is None and process is not None and w.isascii() and len(w) >= 4:
                m = process.extractOne(w, FUZZY_VOCAB, scorer=fuzz.ratio, score_cutoff=82)
                if m:
                    t = _lookup(m[0])
                    if t:
                        t.raw = w
                        uncertain.append({"heard": w, "assumed": m[0]})
            elif t is None and process is None and w.isascii() and len(w) >= 4:
                matches = get_close_matches(w, FUZZY_VOCAB, n=1, cutoff=0.82)
                if matches:
                    t = _lookup(matches[0])
                    if t:
                        t.raw = w
                        uncertain.append({"heard": w, "assumed": matches[0]})
            if t is None:
                unknown.append(w)
                t = Tok("UNK", None, w)
            toks.append(t)
        i += 1
    return toks, uncertain, unknown


def _can_add(cur: int, v: int) -> bool:
    if cur >= 100:
        rem = cur % 100
        if rem == 0:
            return 0 < v < 100
        if rem >= 20 and rem % 10 == 0:
            return 1 <= v <= 9
        return False
    if cur >= 20 and cur % 10 == 0:
        return 1 <= v <= 9
    return False


def merge_numbers(toks: list[Tok]) -> list[Tok]:
    out: list[Tok] = []
    i = 0
    while i < len(toks):
        t = toks[i]
        if t.kind == "NUM" and t.from_word:
            cur, j = t.value, i + 1
            while j < len(toks) and toks[j].kind == "NUM" and toks[j].from_word:
                v = toks[j].value
                if v == 100 and 1 <= cur <= 9:
                    cur *= 100
                elif _can_add(cur, v):
                    cur += v
                else:
                    break
                j += 1
            out.append(Tok("NUM", cur, t.raw, True))
            i = j
        else:
            out.append(t)
            i += 1
    return out


def _num(v) -> str:
    return str(int(v)) if float(v).is_integer() else str(v)


def _build(toks: list[Tok]) -> tuple[str, str, list[str]]:
    sym: list[str] = []
    disp: list[str] = []
    notes: list[str] = []
    prev: str | None = None
    i = 0
    while i < len(toks):
        t = toks[i]
        k = t.kind
        if k in ("NUM", "VAR", "LP"):
            if prev in ("NUM", "VAR", "RP", "POW"):
                sym.append("*")
                if prev == "NUM" and k == "NUM":
                    notes.append("adjacent_numbers")
                    disp.append(" ")
            if k == "NUM":
                sym.append(_num(t.value)); disp.append(_num(t.value))
            elif k == "VAR":
                sym.append(t.value); disp.append(t.value)
            else:
                sym.append("("); disp.append("(")
        elif k == "RP":
            sym.append(")"); disp.append(")")
        elif k == "OP":
            kind = t.value[0]
            sym.append(OP_SYM[kind]); disp.append(OP_DISPLAY[kind])
        elif k == "POW":
            if prev not in ("NUM", "VAR", "RP"):
                notes.append("power_without_base")
            sym.append(f"**{t.value}"); disp.append(f"^{t.value}")
        elif k == "CARET":
            if i + 1 < len(toks) and toks[i + 1].kind == "NUM":
                sym.append(f"**{_num(toks[i + 1].value)}"); disp.append(f"^{_num(toks[i + 1].value)}")
                i += 1
                prev = "POW"
                i += 1
                continue
            notes.append("power_without_exponent")
        prev = k
        i += 1
    return "".join(sym), "".join(disp).strip(), notes


def _confidence(res: ParseResult) -> float:
    c = 1.0 - 0.15 * len(res.uncertain) - 0.25 * len(res.unknown_tokens) - 0.1 * len(res.notes)
    return max(0.05, c)


def _token_details(toks: list[Tok], uncertain: list[dict]) -> list[dict[str, Any]]:
    doubtful = {item["heard"] for item in uncertain}
    assumed = {item["heard"]: item["assumed"] for item in uncertain}
    out = []
    for index, token in enumerate(toks):
        raw = token.raw
        if token.kind == "FILL" or (token.kind == "SIDE" and index > 0 and toks[index - 1].kind == "SIDE"):
            continue
        language_word = assumed.get(raw, raw).lower()
        if any("\u0b80" <= char <= "\u0bff" for char in language_word):
            language = "Tamil"
        elif any("\u0900" <= char <= "\u097f" for char in language_word):
            language = "Hindi"
        elif language_word in L.TANGLISH_WORDS:
            language = "Tamil"
        elif language_word in L.HINDI_LATIN_WORDS:
            language = "Hindi"
        elif raw.isascii() and raw.isalpha():
            language = "English"
        else:
            language = "symbol" if not raw.isalpha() else "unknown"
        if token.kind == "NUM":
            normalized = _num(token.value)
        elif token.kind == "OP":
            normalized = OP_SYM[token.value[0]]
        elif token.kind == "EQ":
            normalized = "="
        elif token.kind == "POW":
            normalized = f"^{token.value}"
        elif token.kind == "SIDE":
            normalized = "both sides"
        elif token.kind in ("VAR",):
            normalized = str(token.value)
        else:
            normalized = raw
        out.append({
            "heard": raw,
            "normalized": normalized,
            "language": language,
            "doubtful": raw in doubtful,
        })
    return out


def parse_utterance(text: str) -> ParseResult:
    split_parts = re.split(
        r"\s*(?:,\s*)?(?:so|therefore|thus|which gives|and gives|அதனால்|எனவே)\s*,?\s*",
        text or "",
        maxsplit=1,
        flags=re.I,
    )
    if len(split_parts) == 2:
        operation = parse_utterance(split_parts[0])
        claimed = parse_utterance(split_parts[1])
        if operation.kind == "operation" and claimed.kind == "equation":
            res = ParseResult(
                kind="claimed_step",
                expression_sym=claimed.expression_sym,
                expression_display=claimed.expression_display,
                operation=operation.operation,
                uncertain=operation.uncertain + claimed.uncertain,
                unknown_tokens=operation.unknown_tokens + claimed.unknown_tokens,
                notes=operation.notes + claimed.notes,
                tokens=operation.tokens + claimed.tokens,
                token_details=operation.token_details + claimed.token_details,
            )
            res.confidence = _confidence(res)
            return res
    toks, uncertain, unknown = tokenize(text or "")
    toks = merge_numbers(toks)
    res = ParseResult(uncertain=uncertain, unknown_tokens=unknown,
                      tokens=[f"{t.kind}:{t.value if t.value is not None else t.raw}" for t in toks],
                      token_details=_token_details(toks, uncertain))
    has_side = any(t.kind == "SIDE" for t in toks)
    core = [t for t in toks if t.kind not in ("FILL", "SIDE", "UNK")]
    eqs = [i for i, t in enumerate(core) if t.kind == "EQ"]

    if len(eqs) == 1 and 0 < eqs[0] < len(core) - 1:
        e = eqs[0]
        ls, ld, n1 = _build(core[:e])
        rs, rd, n2 = _build(core[e + 1:])
        res.notes += n1 + n2
        sym = f"{ls} = {rs}"
        try:
            parse_equation(sym)
        except MathParseError:
            res.notes.append("invalid_expression")
            res.confidence = _confidence(res)
            if res.kind == "unknown":
                parts = re.split(r"\b(?:so|therefore|thus|which gives|and gives)\b|[,]\s*(?=(?:so\b|therefore\b|thus\b))|(?:அதனால்|எனவே)", text or "", flags=re.I)
                if len(parts) >= 2:
                    operation = parse_utterance(parts[0])
                    claimed = parse_utterance(parts[1])
                    if operation.kind == "operation" and claimed.kind == "equation":
                        res.kind = "claimed_step"
                        res.operation = operation.operation
                        res.expression_sym = claimed.expression_sym
                        res.expression_display = claimed.expression_display
                        res.uncertain += operation.uncertain + claimed.uncertain
                        res.unknown_tokens += operation.unknown_tokens + claimed.unknown_tokens
                        res.notes += operation.notes + claimed.notes
                        res.token_details += operation.token_details + claimed.token_details
                        res.confidence = _confidence(res)
            return res
        res.kind, res.expression_sym, res.expression_display = "equation", sym, f"{ld} = {rd}"
    elif len(eqs) > 1:
        res.notes.append("multiple_equals")
    elif len(eqs) == 1:
        res.notes.append("incomplete_equation")
    else:
        ops = [t for t in core if t.kind == "OP"]
        nums = [t for t in core if t.kind == "NUM"]
        vars_ = [t for t in core if t.kind == "VAR"]
        verbs = [t for t in ops if t.value[1]]
        if ops and (has_side or verbs) and (len(nums) == 1 or (not nums and len(vars_) == 1 and has_side)):
            chosen = verbs[0] if verbs else (ops[0] if len(ops) == 1 else None)
            if chosen is None or len({t.value[0] for t in ops}) > 1 and not verbs:
                res.notes.append("ambiguous_operation")
            else:
                if nums:
                    operand_sym = operand_disp = _num(nums[0].value)
                else:
                    operand_sym = operand_disp = vars_[0].value
                if not has_side:
                    res.notes.append("assumed_both_sides")
                res.kind = "operation"
                res.operation = {"op": chosen.value[0], "operand_sym": operand_sym,
                                 "operand_display": operand_disp}
        else:
            s, d, n = _build(core)
            res.notes += n
            if s:
                res.kind, res.expression_sym, res.expression_display = "expression", s, d
    res.confidence = _confidence(res)
    return res


def choose_hypothesis(
    texts: list[str],
    has_previous: bool,
    is_valid_next_step: HypothesisValidator | None = None,
) -> tuple[str, list[str] | None, list[str] | None]:
    candidates = []
    seen = set()
    for index, text in enumerate(texts[:5]):
        normalized = text.strip()
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        parsed = parse_utterance(normalized)
        expected = {"equation"} if not has_previous else {"equation", "operation", "claimed_step"}
        score = parsed.confidence + (2.0 if parsed.kind in expected else -2.0)
        if parsed.kind in {"equation", "operation", "claimed_step"}:
            score += 2.0
        if has_previous and is_valid_next_step and is_valid_next_step(parsed):
            score += 5.0
        if parsed.needs_attention:
            score -= 1.0
        score += 0.05 / (index + 1)
        candidates.append((score, normalized, parsed))
    if not candidates:
        return texts[0] if texts else "", None, None
    candidates.sort(key=lambda item: item[0], reverse=True)
    best_score, best_text, best_parse = candidates[0]
    alternatives = [
        item for item in candidates[1:]
        if best_score - item[0] <= 0.6
        and item[2].kind == best_parse.kind
        and item[2].expression_sym
        and best_parse.expression_sym
        and re.sub(r"\d+", "#", item[2].expression_sym) == re.sub(r"\d+", "#", best_parse.expression_sym)
    ]
    choices: list[str] = []
    if alternatives:
        expressions = [best_parse.expression_sym] + [item[2].expression_sym for item in alternatives]
        number_lists = [re.findall(r"\d+(?:\.\d+)?", expression or "") for expression in expressions]
        common = set(number_lists[0]).intersection(*(set(numbers) for numbers in number_lists[1:]))
        for expression in expressions:
            for number in re.findall(r"\d+(?:\.\d+)?", expression or ""):
                if number not in common and number not in choices:
                    choices.append(number)
        if len(choices) < 2:
            choices = []
    hypotheses = [best_text, *(item[1] for item in alternatives)] if choices else None
    return best_text, choices or None, hypotheses


def parse_confirmation(text: str) -> str:
    """Return 'yes', 'no' or 'unknown' for a spoken confirmation."""
    words = set(re.findall(r"[A-Za-z஀-௿ऀ-ॿ]+", (text or "").lower()))
    yes, no = bool(words & L.YES_WORDS), bool(words & L.NO_WORDS)
    if yes and not no:
        return "yes"
    if no and not yes:
        return "no"
    return "unknown"
