"""Teacher-ready reasoning report (JSON + self-contained, print-to-PDF HTML)."""
from __future__ import annotations

import html
import hashlib
import hmac
import json
import os
from collections import Counter

from . import service

CATEGORY_LABEL = {
    "one_side_only": "Operation applied to one side only",
    "sign_error": "Sign error",
    "arithmetic_error": "Arithmetic error",
    "not_equivalent": "Not equivalent",
    "unparseable": "Could not be parsed",
    "no_progress": "No progress (same equation)",
    "revisits_earlier": "Returned to an earlier step",
    "claim_mismatch": "Claim does not match the spoken operation",
    "distribution_error": "Bracket distribution error",
    "bracket_error": "Bracket dropped or retained incorrectly",
}


def build_report(sid: str) -> dict:
    st = service.session_state(sid)
    steps = [s for s in st["steps"] if s["kind"] != "unparsed" or s["raw_transcript"]]
    records = []
    first_invalid = None
    for s in steps:
        if s["state"] == "pending":
            continue
        rec = {
            "id": s["id"], "step_number": s["idx"], "kind": s["kind"], "source": s["source"],
            "raw_asr_transcript": s["raw_transcript"],
            "student_correction_transcript": s["correction_transcript"],
            "confirmed_transcript": s["confirmed_transcript"],
            "interpreted_expression": s["expression_display"], "interpreted_sympy": s["expression_sym"],
            "operation": s["operation"], "state": s["state"], "verification": s["verification"],
            "error_category": s["error_category"], "hint": s["hint"], "evidence": s["evidence"],
            "asr_engine": s["asr_engine"], "asr_confidence": s["asr_confidence"],
            "in_solution_chain": s["in_chain"],
        }
        records.append(rec)
        if first_invalid is None and s["verification"] == "invalid":
            first_invalid = rec
    final = st["chain"][-1] if st["chain"] else None
    previous = "0" * 64
    chain = []
    for record in records:
        payload = json.dumps(record, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        current = hashlib.sha256((previous + payload).encode("utf-8")).hexdigest()
        chain.append(current)
        previous = current
    secret = os.getenv("REPORT_SIGNING_SECRET", "")
    signature = hmac.new(secret.encode("utf-8"), previous.encode("ascii"), hashlib.sha256).hexdigest() if secret else None
    return {
        "session": st["session"],
        "problem": st["problem"]["expression_display"] if st["problem"] else None,
        "solved": st["solved"],
        "final_answer": final["expression_display"] if final and st["solved"] else None,
        "valid_steps": max(0, len(st["chain"]) - 1),
        "invalid_attempts": sum(1 for r in records if r["verification"] == "invalid"),
        "first_invalid_step": first_invalid,
        "error_categories": dict(Counter(r["error_category"] for r in records if r["verification"] == "invalid")),
        "records": records,
        "integrity": {
            "algorithm": "sha256",
            "hash_chain": chain,
            "head": previous,
            "signature": signature,
            "signed": bool(signature),
        },
        "note": "Raw ASR transcripts are immutable. Corrections are stored as separate records; no step is silently altered.",
    }


def e(x) -> str:
    return html.escape("" if x is None else str(x))


def render_html(rep: dict) -> str:
    rows = []
    for r in rep["records"]:
        v = r["verification"] or ("superseded" if r["state"] == "superseded" else "pending")
        icon = {"verified": "✓ Verified", "invalid": "✕ Not equivalent", "warning": "! No progress"}.get(v, "– " + v)
        cat = CATEGORY_LABEL.get(r["error_category"] or "", "")
        rows.append(f"""
<section class="step {e(v)}">
  <h3>{('Step ' + str(r['step_number'])) if r['step_number'] is not None else 'Utterance'} <span class="badge">{icon}</span></h3>
  <p class="eq" lang="en">{e(r['interpreted_expression'] or '—')}</p>
  <dl>
    <dt>Raw ASR transcript (immutable)</dt><dd>{e(r['raw_asr_transcript'] or '(selected, not spoken)')}</dd>
    <dt>Student correction</dt><dd>{e(r['student_correction_transcript'] or '—')}</dd>
    <dt>Confirmed transcript</dt><dd>{e(r['confirmed_transcript'] or '—')}</dd>
    <dt>Interpreted expression</dt><dd>{e(r['interpreted_expression'] or '—')}</dd>
    {f'<dt>Error type</dt><dd>{e(cat)}</dd>' if cat else ''}
    {f'<dt>Hint given</dt><dd>{e(r["hint"])}</dd>' if r['hint'] else ''}
  </dl>
</section>""")
    fi = rep["first_invalid_step"]
    s = rep["session"]
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>மெய்க்கணக்கு · MeiKanakku report - {e(s['student_name'])}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{{font:16px/1.5 system-ui,sans-serif;background:#F7F6F0;color:#303A35;max-width:760px;margin:0 auto;padding:24px}}
h1{{color:#174E3B;margin:0}} .eq{{font:600 1.4rem 'STIX Two Math',Georgia,serif;margin:.2rem 0 .6rem}}
.step{{background:#fff;border:1px solid #D9DDD3;border-left:6px solid #718076;border-radius:8px;padding:12px 16px;margin:12px 0;break-inside:avoid}}
.step.verified{{border-left-color:#32865B}} .step.invalid{{border-left-color:#C65D4B}} .step.warning{{border-left-color:#D8B77B}}
.badge{{font-size:.8rem;font-weight:600;padding:2px 8px;border-radius:99px;background:#EAF2E9;margin-left:8px}}
dt{{font-size:.75rem;text-transform:uppercase;letter-spacing:.04em;color:#5E6B62;margin-top:6px}} dd{{margin:0}}
.sum{{background:#EAF2E9;border-radius:8px;padding:12px 16px;margin:16px 0}}
@media print{{body{{background:#fff}}}}
</style></head><body>
<h1>மெய்க்கணக்கு · MeiKanakku reasoning report</h1>
<p>{e(s['student_name'])} · {e(s['language'])} · session {e(s['id'])} · {e(s['created_at'])}</p>
<div class="sum"><p class="eq">{e(rep['problem'] or '—')}</p>
<p><strong>Result:</strong> {'Solved: ' + e(rep['final_answer']) if rep['solved'] else 'Not yet solved'} ·
<strong>Valid steps:</strong> {rep['valid_steps']} · <strong>Invalid attempts:</strong> {rep['invalid_attempts']}</p>
{('<p><strong>First invalid step:</strong> ' + e(fi['interpreted_expression']) + ' (' + e(CATEGORY_LABEL.get(fi['error_category'] or '', '')) + ')</p>') if fi else '<p>No invalid steps.</p>'}
</div>
{''.join(rows)}
<p><small>Integrity head: {e(rep['integrity']['head'])} · {'HMAC-SHA256 signed' if rep['integrity']['signed'] else 'Hash chain only'}</small></p>
<p><small>{e(rep['note'])} Use your browser's Print → Save as PDF to produce a PDF.</small></p>
</body></html>"""
