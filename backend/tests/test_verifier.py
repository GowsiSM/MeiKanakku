from app.verifier import check_step, apply_operation

def test_valid_subtract():
    sym, disp = apply_operation("2*x+4 = 10", "sub", "4")
    assert disp == "2x = 6"
    assert check_step("2*x+4 = 10", sym)["status"] == "verified"

def test_divide_to_solution():
    r = check_step("2*x = 6", "x = 3", problem_sym="2*x+4 = 10")
    assert r["status"] == "verified" and r["is_solution"]

def test_invalid_x_equals_6():
    r = check_step("2*x = 6", "x = 6")
    assert r["status"] == "invalid"

def test_one_side_only():
    assert check_step("2*x+4 = 10", "2*x = 10")["category"] == "one_side_only"

def test_sign_error():
    assert check_step("2*x = 6", "x = -3")["category"] == "sign_error"

def test_no_progress_is_warning():
    assert check_step("2*x = 6", "6 = 2*x")["category"] == "no_progress"

def test_revisit_earlier():
    r = check_step("2*x = 6", "2*x+4 = 10", earlier_syms=["2*x+4 = 10"])
    assert r["category"] == "revisits_earlier"

def test_equivalent_not_solution():
    assert not check_step("2*x+4 = 10", "4*x+8 = 20")["is_solution"]

def test_unparseable():
    assert check_step("2*x = 6", "x = import")["category"] == "unparseable"
