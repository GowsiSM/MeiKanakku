import pytest
from app.parser import choose_hypothesis, parse_utterance, parse_confirmation

@pytest.mark.parametrize("text", [
    "Two x plus four equals ten",
    "Rendu x plus naalu equals pathu",
    "ரெண்டு எக்ஸ் பிளஸ் நாலு சமம் பத்து",
    "Do x plus chaar barabar dus",
])
def test_all_languages_normalise_to_same_equation(text):
    r = parse_utterance(text)
    assert r.kind == "equation"
    assert r.expression_sym == "2*x+4 = 10"
    assert r.expression_display == "2x + 4 = 10"
    assert not r.needs_attention

def test_compound_number():
    assert parse_utterance("x equals twenty five").expression_sym == "x = 25"

def test_brackets():
    r = parse_utterance("Two open x plus three close equals fourteen")
    assert r.expression_sym == "2*(x+3) = 14"

def test_operation_both_sides():
    r = parse_utterance("subtract four from both sides")
    assert r.kind == "operation" and r.operation["op"] == "sub" and r.operation["operand_sym"] == "4"

def test_hindi_operation():
    r = parse_utterance("Dono taraf se chaar ghatao")
    assert r.kind == "operation" and r.operation["op"] == "sub"

def test_claimed_operation_and_result():
    r = parse_utterance("subtract four from both sides so 2x equals 6")
    assert r.kind == "claimed_step"
    assert r.operation["op"] == "sub"
    assert r.operation["operand_sym"] == "4"
    assert r.expression_sym == "2*x = 6"

def test_tamil_operation_irandu_pakkam_not_number():
    r = parse_utterance("irandu pakkamum naalu kazhikka")
    assert r.kind == "operation" and r.operation["operand_sym"] == "4"

def test_missing_side_flags_for_confirmation():
    r = parse_utterance("subtract four")
    assert r.kind == "operation" and "assumed_both_sides" in r.notes and r.needs_attention

def test_unknown_word_is_flagged_not_dropped():
    r = parse_utterance("two x plus blorp equals ten")
    assert "blorp" in r.unknown_tokens and r.needs_attention

def test_token_details_keep_language_and_uncertainty():
    r = parse_utterance("Rendu x plus naaluu equals pathu")
    chips = r.to_dict()["token_details"]
    assert chips[0]["heard"] == "rendu" and chips[0]["normalized"] == "2"
    assert chips[0]["language"] == "Tamil"
    uncertain = next(chip for chip in chips if chip["heard"] == "naaluu")
    assert uncertain["doubtful"] and uncertain["language"] == "Tamil"

def test_hypothesis_scoring_flags_digit_ambiguity():
    selected, choices, hypotheses = choose_hypothesis(["x equals fourteen", "x equals forty"], has_previous=True)
    assert selected == "x equals fourteen"
    assert choices == ["14", "40"]
    assert hypotheses == ["x equals fourteen", "x equals forty"]

def test_hypothesis_scoring_can_prefer_a_valid_next_step():
    selected, choices, hypotheses = choose_hypothesis(
        ["x equals six", "x equals three"],
        has_previous=True,
        is_valid_next_step=lambda parsed: parsed.expression_sym == "x = 3",
    )
    assert selected == "x equals three"
    assert choices is None and hypotheses is None

def test_gibberish():
    assert parse_utterance("hello how are you").kind == "unknown"

def test_confirmation():
    assert parse_confirmation("haan sari") == "yes"
    assert parse_confirmation("illa") == "no"
    assert parse_confirmation("hmm") == "unknown"
