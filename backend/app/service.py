"""Session workflow: Listen -> Understand -> Confirm -> Verify -> Learn."""
from __future__ import annotations

import json
import hashlib
import secrets
import uuid
from datetime import datetime, timezone
from typing import Any

from . import db, feedback as fb
from .lexicon import PRACTICE_PROBLEMS
from .parser import ParseResult, choose_hypothesis, parse_confirmation, parse_utterance
from .verifier import MathParseError, apply_operation, check_step, equivalent, parse_equation


class WorkflowError(Exception):
    def __init__(self, msg: str, status: int = 400):
        super().__init__(msg)
        self.status = status


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _loads(s):
    return json.loads(s) if s else None


def _step_out(r: dict) -> dict:
    return {
        "id": r["id"], "idx": r["idx"], "kind": r["kind"], "state": r["state"], "source": r["source"],
        "raw_transcript": r["raw_transcript"], "correction_transcript": r["correction_transcript"],
        "confirmed_transcript": r["confirmed_transcript"], "asr_engine": r["asr_engine"],
        "asr_confidence": r["asr_confidence"], "language": r["language"],
        "expression_sym": r["expr_sym"], "expression_display": r["expr_display"],
        "operation": _loads(r["operation_json"]), "parse": _loads(r["parse_json"]),
        "verification": r["verification"], "error_category": r["error_category"], "hint": r["hint"],
        "evidence": _loads(r["evidence_json"]), "in_chain": bool(r["in_chain"]),
        "replaces_id": r["replaces_id"], "created_at": r["created_at"], "confirmed_at": r["confirmed_at"],
        "justification_transcript": r["justification_transcript"],
    }


def get_session(sid: str) -> dict:
    s = db.one("SELECT * FROM sessions WHERE id=?", (sid,))
    if not s:
        raise WorkflowError("session not found", 404)
    return s


def steps_of(sid: str) -> list[dict]:
    return db.query("SELECT * FROM steps WHERE session_id=? ORDER BY id", (sid,))


def chain(sid: str) -> list[dict]:
    return [r for r in steps_of(sid) if r["in_chain"]]


def pending(sid: str) -> dict | None:
    rows = [r for r in steps_of(sid) if r["state"] == "pending"]
    return rows[-1] if rows else None


def _solved(sid: str) -> bool:
    c = chain(sid)
    if len(c) < 2:
        return False
    last = c[-1]
    return bool(last["verification"] in ("verified", "warning") and
                (_loads(last["evidence_json"]) or {}).get("is_solution"))


def session_state(sid: str) -> dict:
    s = get_session(sid)
    rows = steps_of(sid)
    c = [r for r in rows if r["in_chain"]]
    p = pending(sid)
    problem = c[0] if c else None
    if s["status"] in ("submitted",):
        phase = "submitted"
    elif _solved(sid):
        phase = "solved"
    elif p is not None:
        phase = "awaiting_confirmation"
    elif problem is None:
        phase = "awaiting_problem"
    else:
        phase = "awaiting_step"
    return {
        "session": {"id": s["id"], "student_name": s["student_name"], "language": s["language"],
                    "status": s["status"], "created_at": s["created_at"], "submitted_at": s["submitted_at"]},
        "phase": phase,
        "problem": _step_out(problem) if problem else None,
        "pending": _step_out(p) if p else None,
        "steps": [_step_out(r) for r in rows],
        "chain": [_step_out(r) for r in c],
        "solved": _solved(sid),
    }


def create_session(student_name: str, language: str, problem_id: str | None,
                   problem_expression: str | None = None) -> dict:
    if problem_id and problem_expression:
        raise WorkflowError("choose a practice problem or provide an expression, not both", 422)
    practice_parse = None
    selected_problem = None
    if problem_expression:
        from .verifier import MathParseError
        practice_parse = parse_utterance(problem_expression)
        if practice_parse.kind != "equation" or not practice_parse.expression_sym:
            raise WorkflowError("practice expression must be a supported equation", 422)
        try:
            parse_equation(practice_parse.expression_sym)
        except MathParseError as exc:
            raise WorkflowError("practice expression is not a valid equation", 422) from exc
    elif problem_id:
        selected_problem = next((p for p in PRACTICE_PROBLEMS if p["id"] == problem_id), None)
        if not selected_problem:
            raise WorkflowError("unknown problem", 404)
    sid = uuid.uuid4().hex[:12]
    verification_token = secrets.token_urlsafe(32)
    verification_token_hash = hashlib.sha256(verification_token.encode("ascii")).hexdigest()
    t = now()
    db.execute(
        """INSERT INTO sessions(id,student_name,language,created_at,updated_at,verification_token_hash)
           VALUES (?,?,?,?,?,?)""",
        (sid, student_name.strip() or "Student", language, t, t, verification_token_hash),
    )
    out: dict[str, Any] = {}
    if practice_parse:
        res = practice_parse
        db.execute(
            """INSERT INTO steps(session_id,idx,kind,state,source,language,expr_sym,expr_display,in_chain,
               created_at,confirmed_at,verification,confirmed_transcript) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (sid, 0, "problem", "confirmed", "selected", language, res.expression_sym,
             res.expression_display, 1, t, t, "verified", problem_expression),
        )
    elif selected_problem:
        # selected problems are given, not spoken; they go through the same equation parser
        prob = selected_problem
        sym = prob["expression"]
        res = parse_utterance(prob["expression"])
        sym_s = res.expression_sym or sym
        db.execute(
            """INSERT INTO steps(session_id,idx,kind,state,source,language,expr_sym,expr_display,in_chain,
               created_at,confirmed_at,verification,confirmed_transcript) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (sid, 0, "problem", "confirmed", "selected", language, sym_s,
             res.expression_display or prob["expression"], 1, t, t, "verified", prob["expression"]))
        out["spoken"] = fb.say("problem_set", language, expr=fb.spoken_expr(
            res.expression_display or prob["expression"], language))
    st = session_state(sid)
    st["say"] = out.get("spoken")
    st["verification_token"] = verification_token
    return st


def _prev_chain_sym(sid: str) -> str | None:
    c = chain(sid)
    return c[-1]["expr_sym"] if c else None


def _is_valid_next_hypothesis(
    result: ParseResult, previous: str | None, earlier: list[str], problem: str | None,
) -> bool:
    if previous is None:
        return False
    try:
        if result.kind == "equation":
            expression = result.expression_sym
        elif result.kind == "operation" and result.operation:
            expression, _ = apply_operation(previous, result.operation["op"], result.operation["operand_sym"])
        elif result.kind == "claimed_step" and result.operation and result.expression_sym:
            expected, _ = apply_operation(previous, result.operation["op"], result.operation["operand_sym"])
            if not equivalent(expected, result.expression_sym)[0]:
                return False
            expression = result.expression_sym
        else:
            return False
        if not expression:
            return False
        return check_step(previous, expression, earlier, problem)["status"] == "verified"
    except MathParseError:
        return False


def submit_utterance(sid: str, text: str, language: str | None, engine: str | None,
                     confidence: float | None, source: str = "speech",
                     alternatives: list[str] | None = None) -> dict:
    s = get_session(sid)
    if s["status"] == "submitted":
        raise WorkflowError("session already submitted", 409)
    lang = language or s["language"]
    text = (text or "").strip()
    if not text:
        raise WorkflowError("empty transcript")
    old = pending(sid)
    correction = None
    replaces = None
    if old:
        db.execute("UPDATE steps SET state='superseded' WHERE id=?", (old["id"],))
        replaces = old["id"]
        correction = text
    prev = _prev_chain_sym(sid)
    hypotheses = [text, *(alternatives or [])]
    raw_text = text
    digit_choices = None
    digit_hypotheses = None
    repair_applied = False
    if alternatives:
        current_chain = chain(sid)
        problem = current_chain[0]["expr_sym"] if current_chain else None
        is_valid_next = lambda parsed: _is_valid_next_hypothesis(
            parsed, prev, [row["expr_sym"] for row in current_chain[:-1]], problem,
        )
        text, digit_choices, digit_hypotheses = choose_hypothesis(
            hypotheses, has_previous=prev is not None,
            is_valid_next_step=is_valid_next if prev is not None else None,
        )
        repair_applied = text != raw_text and is_valid_next(parse_utterance(text))
    recorded_text = raw_text if alternatives else text
    res = parse_utterance(text)
    d = res.to_dict()
    if alternatives:
        d["asr_hypotheses"] = hypotheses[:5]
        d["selected_hypothesis"] = text
    if repair_applied:
        d["selection_reason"] = "valid_next_step"
    if digit_choices:
        d["digit_confirmation"] = {"choices": digit_choices, "hypotheses": digit_hypotheses}
        d["needs_attention"] = True
    kind, sym, disp, op_json = None, None, None, None
    say_text: str
    if res.kind == "equation":
        kind = "problem" if prev is None else "rewrite"
        sym, disp = res.expression_sym, res.expression_display
        say_text = fb.say("readback_eq", lang, expr=fb.spoken_expr(disp, lang))
    elif res.kind == "claimed_step":
        if prev is None:
            return _no_interpretation(sid, recorded_text, lang, engine, confidence, d, raw_say=fb.say("need_equation", lang), replaces=replaces, correction=correction)
        kind = "rewrite"
        sym, disp = res.expression_sym, res.expression_display
        op_json = json.dumps(res.operation)
        say_text = fb.say("readback_eq", lang, expr=fb.spoken_expr(disp, lang))
    elif res.kind == "operation":
        if prev is None:
            raise_msg = fb.say("need_equation", lang)
            return _no_interpretation(sid, recorded_text, lang, engine, confidence, d, raw_say=raw_unknown(lang, raise_msg), replaces=replaces, correction=correction)
        try:
            sym, disp = apply_operation(prev, res.operation["op"], res.operation["operand_sym"])
        except MathParseError:
            return _no_interpretation(sid, recorded_text, lang, engine, confidence, d, raw_say=fb.say("unrecognised", lang), replaces=replaces, correction=correction)
        kind = "operation"
        op_json = json.dumps(res.operation)
        say_text = fb.say("readback_op", lang, op=fb.op_name(res.operation["op"], lang),
                          n=res.operation["operand_display"], expr=fb.spoken_expr(disp, lang))
    elif res.kind == "expression":
        return _no_interpretation(sid, recorded_text, lang, engine, confidence, d, raw_say=fb.say("need_equation", lang), replaces=replaces, correction=correction)
    else:
        return _no_interpretation(sid, recorded_text, lang, engine, confidence, d, raw_say=fb.say("unrecognised", lang), replaces=replaces, correction=correction)

    asr_low = confidence is not None and confidence < 0.6
    if asr_low and not res.notes:
        d["notes"].append("low_asr_confidence")
        d["needs_attention"] = True
    sid_step = db.execute(
        """INSERT INTO steps(session_id,idx,kind,state,source,raw_transcript,correction_transcript,asr_engine,
           asr_confidence,language,expr_sym,expr_display,operation_json,parse_json,replaces_id,created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (sid, None, kind, "pending", source, recorded_text, correction, engine, confidence, lang, sym, disp,
         op_json, json.dumps(d), replaces, now()))
    db.execute("UPDATE sessions SET updated_at=? WHERE id=?", (now(), sid))
    st = session_state(sid)
    st["say"] = say_text
    st["needs_attention"] = d["needs_attention"]
    return st


def raw_unknown(lang: str, msg: str) -> str:
    return msg


def _no_interpretation(sid, text, lang, engine, confidence, parse_dict, raw_say, replaces, correction):
    """Record the utterance for audit but do not create a pending interpretation."""
    db.execute(
        """INSERT INTO steps(session_id,idx,kind,state,source,raw_transcript,correction_transcript,asr_engine,
           asr_confidence,language,parse_json,replaces_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (sid, None, "unparsed", "superseded", "speech", text, correction, engine, confidence, lang,
         json.dumps(parse_dict), replaces, now()))
    st = session_state(sid)
    st["say"] = raw_say
    st["unrecognised"] = True
    return st


def confirm(sid: str, decision: str | None, spoken: str | None) -> dict:
    s = get_session(sid)
    if s["status"] == "submitted":
        raise WorkflowError("session already submitted", 409)
    lang = s["language"]
    p = pending(sid)
    if not p:
        raise WorkflowError("nothing is waiting for confirmation", 409)
    if decision is None:
        decision = parse_confirmation(spoken or "")
    if decision not in ("yes", "no"):
        st = session_state(sid)
        st["say"] = fb.say("readback_eq", lang, expr=fb.spoken_expr(p["expr_display"] or "", lang))
        st["unclear_confirmation"] = True
        return st
    if decision == "no":
        db.execute("UPDATE steps SET state='superseded' WHERE id=?", (p["id"],))
        st = session_state(sid)
        st["say"] = fb.say("retry_prompt", lang)
        return st

    prev_sym = _prev_chain_sym(sid)
    t = now()
    confirmed_text = p["correction_transcript"] or p["raw_transcript"]
    if p["kind"] == "problem" or prev_sym is None:
        idx = 0
        db.execute("UPDATE steps SET state='confirmed',idx=?,confirmed_transcript=?,confirmed_at=?,"
                   "verification='verified',in_chain=1 WHERE id=?", (idx, confirmed_text, t, p["id"]))
        st = session_state(sid)
        st["say"] = fb.say("problem_set", lang, expr=fb.spoken_expr(p["expr_display"], lang))
        return st

    c = chain(sid)
    earlier = [r["expr_sym"] for r in c[:-1]]
    result = None
    operation = _loads(p["operation_json"])
    if operation:
        try:
            expected_sym, expected_display = apply_operation(prev_sym, operation["op"], operation["operand_sym"])
            from .verifier import equivalent
            ok, evidence = equivalent(expected_sym, p["expr_sym"])
            if not ok:
                result = {
                    "status": "invalid",
                    "category": "claim_mismatch",
                    "evidence": {
                        "operation": operation,
                        "operation_expected": expected_sym,
                        "operation_expected_display": expected_display,
                        "claimed": p["expr_sym"],
                        "claimed_display": p["expr_display"],
                    },
                    "is_solution": False,
                }
        except MathParseError:
            pass
    if result is None:
        result = check_step(prev_sym, p["expr_sym"], earlier, c[0]["expr_sym"])
    idx = len(c)
    status, cat = result["status"], result["category"]
    hint = None
    in_chain = 1
    if status == "invalid":
        hint_key = fb.HINT_KEYS.get(cat, "inv_not_equivalent")
        if cat == "claim_mismatch":
            hint = fb.say(
                hint_key,
                lang,
                expected=result["evidence"]["operation_expected_display"],
                claimed=result["evidence"]["claimed_display"],
            )
        else:
            hint = fb.say(hint_key, lang)
        in_chain = 0
    elif status == "warning":
        hint = fb.say("warn_no_progress" if cat == "no_progress" else "warn_revisit", lang)
        in_chain = 0  # not progress; kept in the record but does not extend the chain
    db.execute(
        """UPDATE steps SET state='confirmed',idx=?,confirmed_transcript=?,confirmed_at=?,verification=?,
           error_category=?,hint=?,evidence_json=?,in_chain=? WHERE id=?""",
        (idx, confirmed_text, t, status, cat, hint, json.dumps(result["evidence"]), in_chain, p["id"]))
    st = session_state(sid)
    if status == "verified":
        key = "solved" if result["is_solution"] else "verified"
        st["say"] = fb.say(key, lang, expr=fb.spoken_expr(p["expr_display"], lang))
    else:
        st["say"] = hint
    st["last_result"] = {"status": status, "category": cat, "evidence": result["evidence"]}
    return st


def undo(sid: str) -> dict:
    s = get_session(sid)
    if s["status"] == "submitted":
        raise WorkflowError("session already submitted", 409)
    c = chain(sid)
    if len(c) <= 1:
        raise WorkflowError("nothing to undo", 409)
    # Undo hides the step from the chain but keeps it in the audit record.
    db.execute("UPDATE steps SET in_chain=0, state='superseded' WHERE id=?", (c[-1]["id"],))
    return session_state(sid)


def submit_session(sid: str) -> dict:
    s = get_session(sid)
    if s["status"] == "submitted":
        raise WorkflowError("session already submitted", 409)
    if pending(sid):
        raise WorkflowError("confirm or replace the pending step before submitting", 409)
    if not chain(sid):
        raise WorkflowError("nothing to submit", 409)
    from .report import build_report
    integrity = build_report(sid)["integrity"]
    db.execute(
        "UPDATE sessions SET status='submitted', submitted_at=?,report_head=?,report_signature=? WHERE id=?",
        (now(), integrity["head"], integrity["signature"], sid),
    )
    return session_state(sid)


def justify_step(sid: str, text: str) -> dict:
    session = get_session(sid)
    if session["status"] == "submitted":
        raise WorkflowError("session already submitted", 409)
    steps = chain(sid)
    if len(steps) < 2 or steps[-1]["verification"] != "verified":
        raise WorkflowError("there is no verified reasoning step to justify", 409)
    normalized = " ".join((text or "").casefold().split())
    negated = any(word in normalized.split() for word in ("not", "never", "no", "இல்லை", "नहीं"))
    positive = not negated and (
        "both sides" in normalized or "each side" in normalized or "same to both" in normalized
        or ("left" in normalized and "right" in normalized and ("same" in normalized or "equal" in normalized))
        or "keep them balanced" in normalized
        or ("பக்கம்" in normalized and "சமம்" in normalized)
        or ("புறம்" in normalized and "சமம்" in normalized)
        or ("pakkam" in normalized and "samam" in normalized)
        or ("இருபுறம்" in normalized and "சமம்" in normalized)
        or ("दोनों" in normalized and "बराबर" in normalized)
        or "दोनों तरफ" in normalized
    )
    if not positive:
        return {
            "accepted": False,
            "message": "Try explaining that the same operation must be applied to both sides to keep them equal.",
        }
    db.execute(
        "UPDATE steps SET justification_transcript=? WHERE id=?",
        (text.strip(), steps[-1]["id"]),
    )
    return {"accepted": True, "message": "Good explanation: the same operation keeps both sides equal."}
