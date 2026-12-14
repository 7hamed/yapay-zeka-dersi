from pathlib import Path
import time

from conftest import make_tree, snapshot
import dashboard


def test_fixed_cleanup_without_general_delete(tmp_path, monkeypatch):
    make_tree(tmp_path, {"old.tmp": b"old", "zero.txt": b"", "ordinary.txt": b"hello",
                         "old.part": b"partial", "ordinary - Copy.txt": b"hello"})
    monkeypatch.setattr(dashboard, "idle_cutoff", lambda: time.time_ns()+10**9)
    before = snapshot(tmp_path)
    scan = dashboard.scan_folder({"path": str(tmp_path)})
    options = dict(token=scan["token"], goal=1, scores={}, move=True,
                   destination="test", compress=True, remove=False)
    result = dashboard.plan(options)
    assert len(result["cleanup"]) == 4
    for plan in result["plans"]:
        assert plan["changed"] == 4 and plan["gain"] == plan["net"] == 15
        for row in plan["rows"]:
            if row["importance"] == 0:
                assert row["action"] == "DELETE" and row["cleanup"]
            else:
                assert row["action"] == "KEEP"
    disabled = dashboard.plan(dict(options, cleanupZero=False))
    assert not disabled["cleanup"]
    assert all(r["action"] != "DELETE" for p in disabled["plans"] for r in p["rows"])
    old = next(i for i,n in enumerate(scan["nodes"]) if n["name"] == "old.tmp")
    for plan in dashboard.plan(dict(options, scores={str(old): 7}))["plans"]:
        row = next(r for r in plan["rows"] if Path(r["path"]).name == "old.tmp")
        assert row["action"] == "KEEP" and not row["cleanup"]
    assert before == snapshot(tmp_path)


def test_empty_only_cannot_satisfy_space_goal(tmp_path):
    make_tree(tmp_path, {"empty.txt": b""})
    scan = dashboard.scan_folder({"path": str(tmp_path)})
    result = dashboard.plan(dict(token=scan["token"], goal=1, scores={},
                                 move=False, compress=False, remove=False))
    assert result["best"] is None
    assert result["cleanup"] == [{"path": str(tmp_path/"empty.txt"), "size": 0}]
