import pytest

from conftest import fi
from smartstorage.importance import ImportanceRule, apply_rules, resolve_importance


def test_default_importance_is_normal():
    assert resolve_importance("/u/x.txt", []) == 5


def test_closest_parent_wins(tmp_path):
    a, b = tmp_path / "A", tmp_path / "A" / "B"
    rules = [ImportanceRule(str(a), 9), ImportanceRule(str(b), 1)]
    assert resolve_importance(str(b / "f"), rules) == 1
    assert resolve_importance(str(a / "f"), rules) == 9


@pytest.mark.parametrize("score", range(1, 10))
def test_slider_importance(score):
    assert ImportanceRule("/x", score).importance == score


@pytest.mark.parametrize("score", [-1, 0, 10, 2.5, True])
def test_invalid_importance_rejected(score):
    with pytest.raises(ValueError):
        ImportanceRule("/x", score)


def test_apply_rules_assigns_importance(tmp_path):
    from dataclasses import replace
    f = replace(fi("a", 10), path=str(tmp_path / "T" / "a.dat"))
    out = apply_rules([f], [ImportanceRule(str(tmp_path / "T"), 8)])
    assert out[0].importance == 8
