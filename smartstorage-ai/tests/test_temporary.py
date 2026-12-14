import os
import time
from dataclasses import replace

import pytest

import dashboard
from conftest import make_tree
from smartstorage.scanner import scan
from smartstorage.temporary import idle_cutoff, stale_temporary


def test_temp_rules(tmp_path):
    make_tree(tmp_path, {"old.TMP": b"old"})
    f = replace(scan([str(tmp_path)]).files[0], created_ns=None)
    cutoff = idle_cutoff()
    assert stale_temporary(f, cutoff)
    for change in (dict(created_ns=cutoff+1), dict(accessed_ns=cutoff+1),
                   dict(modified_ns=cutoff+1), dict(suffix=".txt")):
        assert not stale_temporary(replace(f, **change), cutoff)
    with open(f.path, "rb") as stream:
        if os.name != "nt":
            import fcntl
            fcntl.flock(stream, fcntl.LOCK_EX)
        assert not stale_temporary(f, cutoff)


def test_temp_plan(tmp_path, monkeypatch):
    make_tree(tmp_path, {"unused.temp": b"unused", "ordinary.txt": b"text"})
    # Simulate a later scan so Windows creation times are also old.
    monkeypatch.setattr(dashboard, "idle_cutoff", lambda: time.time_ns() + 10**9)
    data = dashboard.scan_folder({"path": str(tmp_path)})
    ids = {node["name"]: str(i) for i, node in enumerate(data["nodes"])}
    opts = dict(token=data["token"], scores={"0": 9}, goal=1, move=False,
                compress=False, remove=True)
    for value in [None, 8, 0]:
        if value is not None:
            opts["scores"][ids["unused.temp"]] = value
        for result in dashboard.plan(opts)["plans"]:
            rows = {os.path.basename(r["path"]): r for r in result["rows"]}
            assert rows["unused.temp"]["importance"] == (value or 0)
            assert rows["ordinary.txt"]["importance"] == 9
    opts["scores"][ids["ordinary.txt"]] = 0
    with pytest.raises(ValueError):
        dashboard.plan(opts)
