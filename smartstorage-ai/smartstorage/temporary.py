"""Conservative, read-only stale temporary file classification."""
import os
import time

from .duplicates import matches

IDLE_DAYS = 7
DOWNLOAD_SUFFIXES = {".crdownload", ".part", ".partial", ".download"}


def idle_cutoff():
    return time.time_ns() - IDLE_DAYS * 86400 * 1_000_000_000


def stale_temporary(f, cutoff):
    return f.suffix.lower() in {".tmp", ".temp"} and idle_and_unused(f, cutoff)


def classify_file(f, cutoff):
    """A partial download may start at zero bytes. Check activity first."""
    if f.suffix.lower() in DOWNLOAD_SUFFIXES:
        return "staleDownload" if idle_and_unused(f, cutoff) else "download"
    if f.size_bytes == 0:
        return "empty"
    if stale_temporary(f, cutoff):
        return "temporary"
    return None


def idle_and_unused(f, cutoff):
    if (not f.modified_ns or not f.accessed_ns
            or max(f.modified_ns, f.accessed_ns, f.created_ns or 0) > cutoff):
        return False
    # Use pre-sampling access time, since compression sampling itself reads the file.
    try:
        if not matches(os.stat(f.path, follow_symlinks=False), f):
            return False
        if os.name == "nt":
            import _winapi
            # No sharing: an existing reader/writer prevents this probe.
            handle = _winapi.CreateFile(f.path, _winapi.GENERIC_READ, 0, 0,
                                        _winapi.OPEN_EXISTING, 0, 0)
            _winapi.CloseHandle(handle)
        else:
            import fcntl
            with open(f.path, "rb") as stream:
                fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except OSError:
        return False
