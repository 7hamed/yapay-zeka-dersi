"""Local dashboard with per-file approval. Build web/ first."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from mimetypes import guess_type

from dataclasses import replace
from secrets import token_urlsafe
from threading import Lock
from time import monotonic, time_ns

from smartstorage.actions import build_problem
from smartstorage.disks import read_volume, available_capacity
from smartstorage.duplicates import find_copies
from smartstorage.execution import execute, output_path
from smartstorage.importance import VALID_IMPORTANCE, IMPORTANCE_NORMAL
from smartstorage.models import Preferences, DiskInfo, GIB
from smartstorage.pipeline import analyze_folders, run_all
from smartstorage.serialize import plan_rows
from smartstorage.temporary import IDLE_DAYS, classify_file, idle_cutoff

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "web" / "dist"
ADDRESS = "127.0.0.1:8765"
scans = {}
lock = Lock()
execution_lock = Lock()


def scan_folder(options):
    path = options["path"].strip().strip('"')
    if not path:
        raise ValueError("Klasör yolunu girin.")
    scanned_at = time_ns() // 1_000_000
    scan = analyze_folders([path])
    copies, errors = find_copies(scan.files)
    references = set(copies.values())
    nodes = []
    ids = {}
    for directory in sorted(map(Path, scan.directories), key=lambda p: len(p.parts)):
        ids[directory] = len(nodes)
        nodes.append(dict(name=directory.name or str(directory), parent=ids.get(directory.parent)
                          if directory.parent != directory else None, folder=True, size=0))
    cutoff = idle_cutoff()
    for f in scan.files:
        p = Path(f.path)
        category = "copy" if f.file_id in copies else classify_file(f, cutoff)
        nodes.append(dict(name=p.name, parent=ids[p.parent], folder=False,
                          category=category, temporary=category == "temporary",
                          autoZero=category in {"copy", "temporary", "empty", "staleDownload"},
                          size=f.size_bytes,
                          accessed=f.accessed_ns // 1_000_000 or None,
                          modified=f.modified_ns // 1_000_000 or None,
                          copyOf=copies.get(f.file_id), reference=f.path in references))
    for node in reversed(nodes):
        if node["parent"] is not None:
            nodes[node["parent"]]["size"] += node["size"]
    token = token_urlsafe()
    with lock:
        if len(scans) >= 8:
            scans.pop(next(iter(scans)))
        scans[token] = (monotonic(), scan, nodes, {})
    warnings = list(scan.warnings)
    if errors:
        warnings.append(f"{errors} dosyada kopya kontrolü tamamlanamadı.")
    if scan.truncated:
        warnings.append("Tarama 2000 dosya ile sınırlandı.")
    if scan.skipped:
        warnings.append(f"{len(scan.skipped)} öğe atlandı.")
    return dict(token=token, nodes=nodes, count=len(scan.files), warnings=warnings,
                root=scan.roots[0], idleDays=IDLE_DAYS, scannedAt=scanned_at)


def session(options):
    with lock:
        entry = scans.get(options["token"])
    if not entry or monotonic() - entry[0] > 3600:
        raise ValueError("Tarama süresi doldu. Klasörü yeniden tarayın.")
    return entry[1:]


def get_scan(options):
    return session(options)[:2]


def approve(options):
    with execution_lock:
        scan, _, state = session(options)
        with lock:
            item = state.get("pending", {}).pop(options.get("approval"), None)
            if not item:
                raise ValueError("İşlem geçersiz veya daha önce onaylandı.")
            plan_name, file, action, disk, reference = item
            if state.setdefault("selected", plan_name) != plan_name:
                raise ValueError("Başka bir plan başlatıldı. Yeniden tarayın.")
        execute(file, action, scan.roots[0], disk, reference)
        return {"done": True}


def target_disk(options, scan):
    path = options["destination"].strip().strip('"')
    if not path:
        raise ValueError("Hedef klasör yolunu girin.")
    if options.get("real"):
        disk = read_volume(path, scan.source_volume_id, destination=True)
    else:
        total = round(float(options.get("capacity", 500)) * GIB)
        used = round(float(options.get("used", 400)) * GIB)
        if total <= 0 or not 0 <= used <= total:
            raise ValueError("Kullanılan alan 0 ile disk kapasitesi arasında olmalı.")
        disk = DiskInfo("test", path, total, total-used, True, True, simulated=True)
    return replace(disk, write_mib_s=speed(options, "writeSpeed", 100),
                   link_mib_s=speed(options, "linkSpeed", 1000))


def speed(options, name, default):
    value = float(options.get(name, default))
    if not 0 < value <= 1000000:
        raise ValueError("Geçerli bir aktarım hızı girin.")
    return value


def disk_summary(disk):
    return dict(total=disk.total_bytes, free=disk.free_bytes,
                available=available_capacity(disk), simulated=disk.simulated)


def plan(options):
    scan, nodes, state = session(options)
    scores = []
    files = []
    for i, node in enumerate(nodes):
        parent = node["parent"]
        inherited = IMPORTANCE_NORMAL if parent is None else scores[parent]
        auto_zero = node.get("autoZero")
        score = options["scores"].get(str(i), 0 if auto_zero else inherited)
        if type(score) is not int or not (score in VALID_IMPORTANCE or (auto_zero and score == 0)):
            raise ValueError("Geçersiz önem puanı.")
        scores.append(score)
        if not node["folder"]:
            files.append(replace(scan.files[len(files)], importance=score,
                                 delete_exempt=node["reference"]))
    goal = round(float(options["goal"]))
    if goal <= 0 or not files:
        raise ValueError("Dosya ve pozitif alan hedefi gerekli.")
    objective = options.get("objective", "balanced")
    if objective not in ("balanced", "source", "net"):
        raise ValueError("Geçersiz optimizasyon amacı.")
    move = options["move"] and objective != "net"
    source = read_volume(scan.roots[0], scan.source_volume_id, destination=False)
    disks = [target_disk(options, scan)] if move else []
    prefs = Preferences(scan.source_volume_id, goal, options["compress"], move,
                        tuple(d.volume_id for d in disks), allow_delete=options["remove"],
                        cleanup_zero=options.get("cleanupZero", True) is True,
                        objective=objective, read_mib_s=speed(options, "readSpeed", 1000) if move else 1000)
    problem = build_problem(files, disks, prefs, reason_codes=scan.reason_codes)
    cleanup = [dict(path=f.path, size=f.size_bytes) for f in files if f.cleanup_selected(prefs)]
    plans = []
    for result in run_all(problem).results:
        ev = result.evaluation
        rows = plan_rows(problem, result) if result.feasible else []
        plans.append(dict(name=result.algorithm, status=result.status,
                          cost=ev.total_cost if result.feasible else None,
                          gain=ev.gain_bytes if result.feasible else 0,
                          net=ev.net_saved_bytes if result.feasible else 0,
                          moved=sum(dict(ev.destination_usage_bytes).values()) if result.feasible else 0,
                          seconds=ev.estimated_seconds if result.feasible else 0,
                          base=ev.base_cost if result.feasible else 0,
                          pressure=ev.destination_penalty if result.feasible else 0,
                          storage=ev.storage_penalty if result.feasible else 0,
                          changed=sum(row["action"] != "KEEP" for row in rows),
                          ms=round(result.duration_ms, 2),
                          rows=sorted(rows, key=lambda r: (not r["cleanup"], -r["source_gain_estimate_bytes"]))))
    best = min((i for i, p in enumerate(plans) if p["cost"] is not None),
               key=lambda i: plans[i]["cost"], default=None)
    pending = {}
    by_path = {f.path: f for f in files}
    references = {f.path: by_path[n["copyOf"]] for f, n in zip(files, nodes[-len(files):])
                  if n.get("copyOf")}
    disk = disks[0] if disks else None
    for p in plans:
        for row in p["rows"]:
            action = row["action"]
            if action == "KEEP" or (action == "MOVE" and disk.simulated):
                continue
            file = by_path[row["path"]]
            target = output_path(file, action, disk)
            row["output"] = str(target) if target else None
            row["approval"] = token_urlsafe()
            pending[row["approval"]] = (p["name"], file, action, disk, references.get(file.path))
    with lock:
        if "selected" in state:
            raise ValueError("İşlem başlatıldı. Yeniden tarayın.")
        state["pending"] = pending
    return dict(plans=plans, best=best, cleanup=cleanup, source=disk_summary(source),
                target=disk_summary(disks[0]) if move else None)


class Handler(BaseHTTPRequestHandler):
    def send_data(self, data, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = (DIST / (self.path.lstrip("/") or "index.html")).resolve()
        if not path.is_relative_to(DIST) or not path.is_file():
            return self.send_error(404)
        self.send_data(path.read_bytes(), guess_type(path.name)[0] or "application/octet-stream")

    def do_POST(self):
        if (self.path not in ("/scan", "/plan", "/example", "/target", "/approve") or self.headers.get("Host") != ADDRESS
                or self.headers.get("Origin") != "http://" + ADDRESS
                or self.headers.get_content_type() != "application/json"):
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 1048576:
                raise ValueError("Geçersiz istek.")
            options = json.loads(self.rfile.read(size))
            if self.path == "/example":
                data = {"path": str(ROOT / "test_data" / "demo_kullanici")}
            elif self.path == "/target":
                data = disk_summary(target_disk(options, get_scan(options)[0]))
            elif self.path == "/approve":
                data = approve(options)
            else:
                data = (scan_folder if self.path == "/scan" else plan)(options)
            self.send_data(json.dumps(data).encode(), "application/json")
        except (AttributeError, OverflowError, ValueError, OSError, KeyError, TypeError) as exc:
            self.send_data(json.dumps({"error": str(exc)}).encode(), "application/json", 400)


if __name__ == "__main__":
    print("http://" + ADDRESS, flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
