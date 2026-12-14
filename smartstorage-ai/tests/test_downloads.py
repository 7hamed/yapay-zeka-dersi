import time
from dataclasses import replace
from pathlib import Path

import pytest

import dashboard
from conftest import make_tree
from smartstorage.scanner import scan
from smartstorage.temporary import classify_file, idle_cutoff


@pytest.mark.parametrize("extension", [".part", ".CRDOWNLOAD", ".download", ".partial"])
def test_download_activity(tmp_path, extension):
    make_tree(tmp_path, {"file" + extension: b"partial"})
    file = replace(scan([str(tmp_path)]).files[0], created_ns=None)
    cutoff = idle_cutoff()
    assert classify_file(file, cutoff) == "staleDownload"
    for field in ("accessed_ns", "created_ns", "modified_ns"):
        assert classify_file(replace(file, **{field: cutoff+1}), cutoff) == "download"
    assert classify_file(replace(file, size_bytes=0, accessed_ns=cutoff+1), cutoff) == "download"


def test_download_plan(tmp_path, monkeypatch):
    make_tree(tmp_path, {"Downloads/finished.pdf": b"done", "empty.txt": b"",
                         "unfinished.download": b"partial", "old.bak": b"backup"})
    monkeypatch.setattr(dashboard, "idle_cutoff", lambda: time.time_ns()+10**9)
    data = dashboard.scan_folder({"path": str(tmp_path)})
    ids = {n["name"]: str(i) for i,n in enumerate(data["nodes"])}
    options = dict(token=data["token"], scores={"0": 9}, goal=1,
                   move=False, compress=False, remove=True)
    for override in (None, 6, 0):
        for name in ("empty.txt", "unfinished.download"):
            if override is not None:
                options["scores"][ids[name]] = override
        for result in dashboard.plan(options)["plans"]:
            rows = {Path(r["path"]).name:r for r in result["rows"]}
            assert rows["empty.txt"]["importance"] == (override or 0)
            assert rows["empty.txt"]["source_gain_estimate_bytes"] == 0
            assert rows["unfinished.download"]["importance"] == (override or 0)
            assert rows["finished.pdf"]["importance"] == rows["old.bak"]["importance"] == 9
    options["scores"][ids["finished.pdf"]] = 0
    with pytest.raises(ValueError):
        dashboard.plan(options)
