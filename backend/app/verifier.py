"""Deterministic step verification with SymPy.

No LLM is involved. A step is *verified* only when its solution set equals the
previous step's solution set. The student's mathematics is never altered: an
invalid step is reported as invalid, with a category and a fixed hint key.
"""
from __future__ import annotations

import re
from typing import Any

import sympy as sp
from sympy.parsing.sympy_parser import parse_expr, standard_transformations

_SAFE = re.compile(r"^[0-9a-z+\-*/().=\s]+$")
_TRANSFORMS = standard_transformations


class MathParseError(ValueError):
    pass


def _local_dict(s: str) -> dict[str, sp.Symbol]:
    return {c: sp.Symbol(c) for c in set(re.findall(r"[a-z]+", s))}


def parse_side(s: str) -> sp.Expr:
    s = s.strip()
    if not s or not _SAFE.match(s):
        raise MathParseError(f"unsupported characters in: {s!r}")
    if any(len(w) > 1 for w in re.findall(r"[a-z]+", s)):
        raise MathParseError("only single-letter variables are supported")
    try:
        expr = parse_expr(s, local_dict=_local_dict(s), transformations=_TRANSFORMS)
    except Exception as exc:  # sympy raises many exception types
        raise MathParseError(str(exc)) from exc
    if not isinstance(expr, sp.Expr):
        raise MathParseError("not an expression")
    return sp.nsimplify(expr, rational=True)


def _parse_side_unexpanded(s: str) -> sp.Expr:
    s = s.strip()
    if not s or not _SAFE.match(s):
        raise MathParseError(f"unsupported characters in: {s!r}")
    try:
        expr = parse_expr(s, local_dict=_local_dict(s), transformations=_TRANSFORMS, evaluate=False)
    except Exception as exc:
        raise MathParseError(str(exc)) from exc
    if not isinstance(expr, sp.Expr):
        raise MathParseError("not an expression")
    return expr


def parse_equation(s: str) -> tuple[sp.Expr, sp.Expr]:
    if s.count("=") != 1:
        raise MathParseError("an equation needs exactly one '='")
    left, right = s.split("=")
    return parse_side(left), parse_side(right)


def fmt(expr: sp.Expr) -> str:
    """Human display string for a SymPy expression (used for computed steps)."""
    s = sp.sstr(expr)
    s = s.replace("**", "^")
    s = re.sub(r"(\d)\*([A-Za-z(])", r"\1\2", s)
    s = s.replace("*", " × ").replace("/", " / ")
    s = re.sub(r"(?<=\S) - ", " − ", s)
    s = re.sub(r"^-(?=\S)", "−", s)
    return s


def fmt_equation(l: sp.Expr, r: sp.Expr) -> str:
    return f"{fmt(l)} = {fmt(r)}"


def to_sym(l: sp.Expr, r: sp.Expr) -> str:
    return f"{sp.sstr(l)} = {sp.sstr(r)}"


def apply_operation(prev_sym: str, op: str, operand_sym: str) -> tuple[str, str]:
    """Apply `op` with `operand` to both sides of the previous equation."""
    l, r = parse_equation(prev_sym)
    n = parse_side(operand_sym)
    if op == "add":
        l2, r2 = l + n, r + n
    elif op == "sub":
        l2, r2 = l - n, r - n
    elif op == "mul":
        l2, r2 = l * n, r * n
    elif op == "div":
        if n == 0:
            raise MathParseError("division by zero")
        l2, r2 = l / n, r / n
    else:
        raise MathParseError(f"unknown operation {op}")
    l2, r2 = sp.expand(l2), sp.expand(r2)
    return to_sym(l2, r2), fmt_equation(l2, r2)


def _solution_set(l: sp.Expr, r: sp.Expr):
    d = sp.simplify(l - r)
    syms = sorted(d.free_symbols, key=str)
    if not syms:
        return sp.S.UniversalSet if d == 0 else sp.S.EmptySet
    if len(syms) == 1:
        return sp.solveset(d, syms[0], domain=sp.S.Reals)
    return None


def _set_str(s) -> str:
    if s is None:
        return "multi-variable"
    if s == sp.S.UniversalSet:
        return "all values"
    if s == sp.S.EmptySet:
        return "no solution"
    return str(s)


def equivalent(prev: str, new: str) -> tuple[bool, dict[str, Any]]:
    l1, r1 = parse_equation(prev)
    l2, r2 = parse_equation(new)
    s1, s2 = _solution_set(l1, r1), _solution_set(l2, r2)
    evidence = {"prev_solution_set": _set_str(s1), "new_solution_set": _set_str(s2)}
    if s1 is not None and s2 is not None:
        return bool(s1 == s2), evidence
    d1, d2 = sp.simplify(l1 - r1), sp.simplify(l2 - r2)
    if d1 == 0:
        return bool(d2 == 0), evidence
    ratio = sp.simplify(d2 / d1)
    return bool(not ratio.free_symbols and ratio != 0), evidence


def _same(a: sp.Expr, b: sp.Expr) -> bool:
    return sp.simplify(a - b) == 0


def classify_error(prev: str, new: str) -> str:
    l1, r1 = parse_equation(prev)
    l2, r2 = parse_equation(new)
    p_left, p_right = prev.split("=", 1)
    if "(" in prev:
        for before_text, after in ((p_left, l2), (p_right, r2)):
            before = _parse_side_unexpanded(before_text)
            expanded = sp.expand(before)
            if expanded != before and not _same(sp.expand(after), expanded):
                expected_terms = set(sp.Add.make_args(expanded))
                actual_terms = set(sp.Add.make_args(sp.expand(after)))
                if actual_terms and actual_terms < expected_terms:
                    return "bracket_error"
                return "distribution_error"
    if (_same(r1, r2) and not _same(l1, l2)) or (_same(l1, l2) and not _same(r1, r2)):
        return "one_side_only"
    s1, s2 = _solution_set(l1, r1), _solution_set(l2, r2)
    if isinstance(s1, sp.FiniteSet) and isinstance(s2, sp.FiniteSet) and len(s1) == 1 and len(s2) == 1:
        a, b = list(s1)[0], list(s2)[0]
        if a != 0 and _same(a, -b):
            return "sign_error"
        return "arithmetic_error"
    return "not_equivalent"


def _same_equation(a: str, b: str) -> bool:
    l1, r1 = parse_equation(a)
    l2, r2 = parse_equation(b)
    return (_same(l1, l2) and _same(r1, r2)) or (_same(l1, r2) and _same(r1, l2))


def is_solution_form(sym: str) -> bool:
    l, r = parse_equation(sym)
    return (l.is_Symbol and not r.free_symbols) or (r.is_Symbol and not l.free_symbols)


def check_step(prev_sym: str, new_sym: str, earlier_syms: list[str] | None = None,
               problem_sym: str | None = None) -> dict[str, Any]:
    """Verify `new_sym` against the previous chain step."""
    try:
        ok, evidence = equivalent(prev_sym, new_sym)
    except MathParseError as exc:
        return {"status": "invalid", "category": "unparseable", "evidence": {"error": str(exc)}, "is_solution": False}

    if not ok:
        return {"status": "invalid", "category": classify_error(prev_sym, new_sym),
                "evidence": evidence, "is_solution": False}

    category = None
    status = "verified"
    if _same_equation(prev_sym, new_sym):
        status, category = "warning", "no_progress"
    else:
        for e in earlier_syms or []:
            if _same_equation(e, new_sym):
                status, category = "warning", "revisits_earlier"
                break
    is_solution = False
    try:
        is_solution = is_solution_form(new_sym) and (
            problem_sym is None or equivalent(problem_sym, new_sym)[0])
    except MathParseError:
        pass
    evidence["is_solution"] = is_solution
    return {"status": status, "category": category, "evidence": evidence, "is_solution": is_solution}
