"""Execute one approved suggestion from a server-side scan."""
import hashlib
import os
import shutil
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, BadZipFile

from .disks import available_capacity, read_volume
from .duplicates import digest, matches


def output_path(file, action, disk):
    source = Path(file.path)
    if action == "COMPRESS":
        return source.with_name(source.name + ".zip")
    if action == "MOVE" and not disk.simulated:
        return Path(disk.mountpoint) / source.name


def check_source(file, root):
    path = Path(file.path)
    if (not path.is_relative_to(root) or path.resolve(strict=True) != path
            or not matches(path.lstat(), file)):
        raise ValueError("Dosya değişti veya güvenli değil. Yeniden tarayın.")
    return path


def write_verified(file, target, archive):
    # Exclusive creation prevents overwriting another file, even on a name collision.
    with target.open("x+b") as out:
        identity = os.fstat(out.fileno())
        try:
            with open(file.path, "rb") as src:
                if not matches(os.fstat(src.fileno()), file):
                    raise ValueError("Kaynak değişti.")
                if archive:
                    with ZipFile(out, "w", ZIP_DEFLATED, allowZip64=True) as z:
                        with z.open(target.stem, "w", force_zip64=True) as member:
                            shutil.copyfileobj(src, member)
                    if out.tell() >= file.size_bytes:
                        raise ValueError("ZIP dosyası alan kazandırmıyor.")
                else:
                    shutil.copyfileobj(src, out)
            out.flush()
            os.fsync(out.fileno())
            out.seek(0)
            if archive:
                with ZipFile(out) as z, z.open(target.stem) as member:
                    copied = hashlib.file_digest(member, "sha256").digest()
            else:
                copied = hashlib.file_digest(out, "sha256").digest()
            if copied != digest(file):
                raise ValueError("İçerik doğrulanamadı.")
            return os.fstat(out.fileno())
        except (OSError, ValueError, BadZipFile) as exc:
            out.close()
            if os.path.samestat(identity, target.lstat()):
                target.unlink()
            raise ValueError(f"Çıktı oluşturulamadı. {exc}") from exc


def execute(file, action, root, disk=None, reference=None):
    source = check_source(file, root)
    if action == "DELETE":
        if reference:
            check_source(reference, root)
            if digest(reference) != digest(file):
                raise ValueError("Kopya doğrulanamadı.")
    elif action in ("MOVE", "COMPRESS"):
        target = output_path(file, action, disk)
        if action == "MOVE":
            if disk.simulated:
                raise ValueError("Sanal hedefe taşıma yapılamaz.")
            current = read_volume(disk.mountpoint, file.volume_id, destination=True)
            if (current.volume_id != disk.volume_id or current.mountpoint != disk.mountpoint
                    or available_capacity(current) < file.size_bytes):
                raise ValueError("Hedef değişti veya yeterli alan yok.")
        try:
            written = write_verified(file, target, action == "COMPRESS")
        except FileExistsError:
            raise ValueError("Hedef dosya zaten var. Üzerine yazılmadı.") from None
        actual = target.lstat()
        if (not os.path.samestat(written, actual) or written.st_size != actual.st_size
                or target.resolve(strict=True) != target):
            raise ValueError("Hedef değişti. Kaynak korundu.")
    else:
        raise ValueError("Geçersiz işlem.")
    check_source(file, root).unlink()
