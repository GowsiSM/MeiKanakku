"""Deterministic, SymPy-checked practice items for recorded misconceptions."""
from __future__ import annotations

import hashlib

from .verifier import apply_operation, check_step

SUPPORTED = {
    "one_side_only",
    "distribution_error",
    "bracket_error",
    "sign_error",
    "arithmetic_error",
}


def _problem(category: str, a: int, b: int, solution: int) -> tuple[str, str | None]:
    if category in {"distribution_error", "bracket_error"}:
        c = a * (solution + b)
        problem = f"{a}*(x+{b}) = {c}"
        incorrect = f"{a}*x+{b} = {c}" if category == "distribution_error" else f"{a}*x = {c}"
        return problem, incorrect
    c = a * solution + b
    problem = f"{a}*x+{b} = {c}"
    if category == "one_side_only":
        return problem, f"{a}*x = {c}"
    if category == "sign_error":
        return f"{a}*x = {a * solution}", f"x = {-solution}"
    if category == "arithmetic_error":
        return problem, f"{a}*x = {c + 1}"
    return problem, f"{a}*x = {c}"


def generate(category: str, seed: str) -> dict:
    target = category if category in SUPPORTED else "one_side_only"
    offset = int.from_bytes(hashlib.sha256(seed.encode("utf-8")).digest()[:2], "big")
    items = []
    for index in range(3):
        a = 2 + (offset + index * 3) % 4
        b = 1 + (offset // 7 + index * 2) % 6
        solution = 2 + (offset // 13 + index * 3) % 7
        problem, incorrect = _problem(target, a, b, solution)
        if target == "sign_error":
            correct_sym, correct_display = f"x = {solution}", f"x = {solution}"
        elif target in {"distribution_error", "bracket_error"}:
            correct_sym, correct_display = apply_operation(problem, "sub", str(a * b))
        else:
            correct_sym, correct_display = apply_operation(problem, "sub", str(b))
        first_check = check_step(problem, correct_sym)
        final_check = check_step(problem, f"x = {solution}", problem_sym=problem)
        if first_check["status"] != "verified" or not final_check["is_solution"]:
            raise RuntimeError(f"generated practice failed SymPy verification for {target}")
        items.append({
            "problem": problem,
            "correct_step": correct_display,
            "final_answer": f"x = {solution}",
            "incorrect_example": incorrect,
            "verified": True,
        })
    return {
        "category": target,
        "label": {
            "one_side_only": "Apply the operation to both sides",
            "distribution_error": "Distribute across every term",
            "bracket_error": "Keep all terms inside the brackets",
            "sign_error": "Preserve the sign when dividing",
            "arithmetic_error": "Recheck the arithmetic",
        }[target],
        "items": items,
    }
