import os

import pytest

from dashboard import plan, scan_folder
from smartstorage.duplicates import find_copies
from smartstorage.scanner import scan


def fixture_file(path, content=b"same"):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    os.utime(path, (1700000000, 1700000000))
    return path


def test_duplicate_plan_and_override(tmp_path):
    ref = fixture_file(tmp_path / "a.txt")
    copy = fixture_file(tmp_path / "a - Copy.txt")
    data = scan_folder({"path": str(tmp_path)})
    ids = {n["name"]: str(i) for i, n in enumerate(data["nodes"])}
    assert next(n for n in data["nodes"] if n.get("copyOf"))["copyOf"] == str(ref)
    opts = dict(token=data["token"], scores={"0": 9}, compress=False,
                remove=True, move=False, goal=4)
    for value in [None, 7, 0]:
        if value is not None:
            opts["scores"][ids[copy.name]] = value
        for result in plan(opts)["plans"]:
            rows = {r["path"]: r for r in result["rows"]}
            assert rows[str(ref)]["importance"] == 9
            assert rows[str(ref)]["action"] == "KEEP"
            assert rows[str(copy)]["importance"] == (value or 0)
    assert plan(dict(opts, goal=8))["best"] is None
    for key in ["0", ids[ref.name]]:
        with pytest.raises(ValueError):
            plan(dict(opts, scores={key: 0}))


def test_same_size_different_content_and_renamed_copies(tmp_path):
    fixture_file(tmp_path / "a.txt")
    other = fixture_file(tmp_path / "sub" / "a.txt", b"diff")
    fixture_file(tmp_path / "renamed.txt")
    fixture_file(tmp_path / "third.txt")
    fixture_file(tmp_path / "same.exe")
    snapshot = scan([str(tmp_path)])
    copies, errors = find_copies(snapshot.files)
    assert not errors and len(copies) == 3
    for f in snapshot.files:
        if f.path == str(other):
            assert f.file_id not in copies and f.path not in copies.values()


def test_changed_candidate_is_not_a_copy(tmp_path):
    fixture_file(tmp_path / "a.txt")
    b = fixture_file(tmp_path / "b.txt")
    snapshot = scan([str(tmp_path)])
    b.write_bytes(b"changed")
    assert find_copies(snapshot.files) == ({}, 1)
