from dataclasses import replace
from types import SimpleNamespace

import pytest

import dashboard
from conftest import fi, prefs
from smartstorage.actions import build_problem
from smartstorage.disks import read_volume, volume_id_for_path
from smartstorage.models import DiskInfo, MIB
from smartstorage.pipeline import run_all
from smartstorage.scoring import evaluate, PlanState


def scenario(objective="balanced", used=8000, speed=100, goal=600):
    destination = DiskInfo("sim:D", "D", 10000*MIB, (10000-used)*MIB,
                           True, True, simulated=True, write_mib_s=speed)
    return build_problem([fi("a", 1000, 600)], [destination],
                         replace(prefs(goal, allow_delete=True), objective=objective))


def test_pressure_example():
    problem = scenario()
    move = evaluate(problem, (2,))
    assert move.feasible and move.net_saved_bytes == 0
    assert move.gain_bytes == 1000*MIB
    assert move.base_cost == pytest.approx(3.0675)
    assert move.destination_penalty == pytest.approx(2.465)
    assert move.storage_penalty == 3
    assert move.total_cost == pytest.approx(8.5325)
    assert evaluate(problem, (1,)).total_cost == pytest.approx(4.93416667)
    assert evaluate(problem, (3,)).total_cost == pytest.approx(7.1675)
    assert evaluate(scenario(used=2000), (2,)).destination_penalty == pytest.approx(.065)


@pytest.mark.parametrize("mode,used,speed,expected", [
    ("balanced", 8000, 100, "COMPRESS"), ("source", 2000, 100, "MOVE"),
    ("source", 8000, 100, "COMPRESS"), ("source", 2000, 5, "COMPRESS"),
    ("net", 2000, 100, "COMPRESS"), ("source", 9000, 100, "COMPRESS"),
])
def test_all_solvers(mode, used, speed, expected):
    p = scenario(mode, used, speed)
    for r in run_all(p).results:
        assert r.feasible and r.plan["a"].split(":")[1] == expected
        assert r.evaluation.net_saved_bytes == (0 if expected == "MOVE" else 600*MIB)


def test_no_net_credit_for_moves_or_invalid_capacity(tmp_path):
    p = scenario("net")
    assert all(c.kind.value != "MOVE" for c in p.candidates[0])
    with pytest.raises(ValueError):
        dashboard.target_disk(dict(destination="x", capacity=1, used=2), None)
    vid = volume_id_for_path(str(tmp_path))
    with pytest.raises(ValueError, match="Aynı"):
        read_volume(str(tmp_path), vid, destination=True)
    real = dashboard.target_disk(dict(destination=str(tmp_path), real=True),
                                 SimpleNamespace(source_volume_id="different"))
    assert not real.simulated and real.total_bytes >= real.free_bytes > 0


def test_mixed_plan_incremental_pressure_matches_full_evaluation():
    disk = DiskInfo("sim:D", "D", 10000*MIB, 2000*MIB, True, True, link_mib_s=30)
    p = build_problem([fi("a", 500), fi("b", 500), fi("c", 500, 400)], [disk],
                      replace(prefs(1200), read_mib_s=20))
    st = PlanState(p, (1, 0, 1))
    gain, cost, ok = st.try_changes([(1, 1)])
    ev = evaluate(p, (1, 1, 1))
    assert ok and ev.feasible and gain == 1400*MIB and ev.net_saved_bytes == 400*MIB
    assert ev.destination_penalty == pytest.approx(2.465)
    assert ev.storage_penalty == pytest.approx(2)
    assert ev.estimated_seconds == pytest.approx(60.15)
    assert cost == pytest.approx(ev.total_cost)
    st.apply([(1, 1)])
    assert st.cost == pytest.approx(cost)
