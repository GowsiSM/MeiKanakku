import pytest

from app.practice import generate
from app.parser import parse_utterance
from app.verifier import check_step


@pytest.mark.parametrize("category", [
    "one_side_only", "distribution_error", "bracket_error", "sign_error", "arithmetic_error",
])
def test_generated_practice_has_three_verified_answers_and_targeted_example(category):
    exercises = generate(category, "fixture-session")
    assert len(exercises["items"]) == 3
    for item in exercises["items"]:
        assert item["verified"]
        correct = parse_utterance(item["correct_step"]).expression_sym
        final = parse_utterance(item["final_answer"]).expression_sym
        assert correct and check_step(item["problem"], correct)["status"] == "verified"
        assert final and check_step(item["problem"], final, problem_sym=item["problem"])["is_solution"]
        assert check_step(item["problem"], item["incorrect_example"])["category"] == category
