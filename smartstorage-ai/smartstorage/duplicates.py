"""Find identical local files within a scan. Reads only same-size candidates."""
import hashlib
import os
import re
import stat
from collections import defaultdict

from .scanner import CLOUD_ATTRS, FILE_ATTRIBUTE_REPARSE_POINT, FILE_ATTRIBUTE_RECALL_ON_OPEN

COPY = re.compile(r"(?:[- _](?:copy|kopya)(?:\s*\(\d+\))?|\s*\(\d+\))$", re.I)


def reference_key(f):
    # A copy may preserve both timestamps or have an entirely different name.
    stem = os.path.splitext(f.name)[0]
    return (bool(COPY.search(stem)), f.created_ns or f.modified_ns, f.modified_ns,
            -f.accessed_ns, f.name.casefold(), f.path)


def matches(st, f):
    direct = getattr(st, "st_file_attributes", 0) & ~FILE_ATTRIBUTE_RECALL_ON_OPEN
    return (stat.S_ISREG(st.st_mode) and st.st_nlink == 1
            and not (direct | f.attributes) & (CLOUD_ATTRS | FILE_ATTRIBUTE_REPARSE_POINT)
            and st.st_size == f.size_bytes and st.st_mtime_ns == f.modified_ns
            and st.st_ino == f.inode and f.volume_id == f"dev:{st.st_dev:x}")


def digest(f):
    if not matches(os.stat(f.path, follow_symlinks=False), f):
        raise OSError("Changed file")
    with open(f.path, "rb") as stream:
        if not matches(os.fstat(stream.fileno()), f):
            raise OSError("Changed file")
        h = hashlib.sha256()
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
        if not matches(os.fstat(stream.fileno()), f):
            raise OSError("Changed file")
    return h.digest()


def find_copies(files):
    sizes = defaultdict(list)
    for f in files:
        if f.size_bytes and not f.attributes & (CLOUD_ATTRS | FILE_ATTRIBUTE_REPARSE_POINT):
            sizes[f.size_bytes].append(f)
    copies = {}
    errors = 0
    for group in sizes.values():
        if len(group) < 2:
            continue
        identical = defaultdict(list)
        for f in group:
            try:
                identical[digest(f)].append(f)
            except OSError:
                errors += 1
        for same in identical.values():
            if len(same) < 2:
                continue
            reference = min(same, key=reference_key)
            for f in same:
                if f != reference:
                    copies[f.file_id] = reference.path
    return copies, errors
