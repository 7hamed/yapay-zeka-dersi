from zipfile import ZipFile

import pytest

import dashboard
from smartstorage import execution
from smartstorage.models import DiskInfo, GIB


def proposed(folder, **opts):
    token = dashboard.scan_folder({"path": str(folder)})["token"]
    options = dict(token=token, goal=1, scores={}, move=False, compress=False, remove=False)
    result = dashboard.plan(options | opts)
    rows = result["plans"][0]["rows"]
    return dict(token=token, approval=rows[0].get("approval")), rows


def test_approve_only_planned_copy_once(tmp_path):
    original = tmp_path / "a.txt"
    copy = tmp_path / "a - Copy.txt"
    original.write_bytes(b"abc")
    copy.write_bytes(b"abc")
    request, rows = proposed(tmp_path)
    assert "approval" not in rows[1]
    with pytest.raises(ValueError):
        dashboard.approve(request | {"approval": "unknown"})
    assert copy.exists()
    dashboard.approve(request | {"path": str(original)})
    assert original.exists() and not copy.exists()
    with pytest.raises(ValueError):
        dashboard.approve(request)


def test_stale_file(tmp_path):
    path = tmp_path / "a.txt"
    path.write_bytes(b"abc")
    request, _ = proposed(tmp_path, remove=True)
    path.write_bytes(b"updated")
    with pytest.raises(ValueError):
        dashboard.approve(request)
    assert path.read_bytes() == b"updated"


def test_compress_and_collision(tmp_path):
    path = tmp_path / "a.txt"
    data = b"abc" * 1000000
    path.write_bytes(data)
    request, rows = proposed(tmp_path, compress=True)
    assert rows[0]["action"] == "COMPRESS"
    dashboard.approve(request)
    assert not path.exists()
    with ZipFile(tmp_path / "a.txt.zip") as archive:
        assert archive.read("a.txt") == data
    path.write_bytes(data)
    request, _ = proposed(tmp_path, compress=True)
    with pytest.raises(ValueError):
        dashboard.approve(request)
    assert path.read_bytes() == data


def test_move_requires_real_volume(tmp_path, monkeypatch):
    path = tmp_path / "a.txt"
    path.write_bytes(b"abc")
    request, rows = proposed(tmp_path, move=True, destination="test")
    assert rows[0]["action"] == "MOVE" and request["approval"] is None
    with pytest.raises(ValueError):
        dashboard.approve(request)
    target = tmp_path / "other"
    target.mkdir()
    disk = DiskInfo("other", str(target), GIB, GIB, True, True)
    monkeypatch.setattr(execution, "read_volume", lambda *a, **kw: disk)
    file = dashboard.get_scan(request)[0].files[0]
    execution.execute(file, "MOVE", tmp_path, disk)
    assert not path.exists() and (target / path.name).read_bytes() == b"abc"
