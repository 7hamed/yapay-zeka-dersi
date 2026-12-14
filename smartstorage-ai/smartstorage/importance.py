"""Folder-based importance rules (SPEC_v2 §8).

Importance is NEVER inferred from file age or name. It comes only from
user-configured folder rules; the default is 5 (normal).
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Iterable

from .models import FileInfo
from .pathutil import depth, is_within

IMPORTANCE_LOW = 1
IMPORTANCE_NORMAL = 5
IMPORTANCE_HIGH = 9
# Manual scores only. The dashboard separately validates automatic zero scores.
VALID_IMPORTANCE = tuple(range(IMPORTANCE_LOW, IMPORTANCE_HIGH + 1))

@dataclass(frozen=True)
class ImportanceRule:
    path: str
    importance: int

    def __post_init__(self) -> None:
        if type(self.importance) is not int or self.importance not in VALID_IMPORTANCE:
            raise ValueError(f"importance must be one of {VALID_IMPORTANCE}")


def resolve_importance(path: str, rules: Iterable[ImportanceRule]) -> int:
    """The closest matching parent wins."""
    best = max((rule for rule in rules if is_within(path, rule.path)),
               key=lambda rule: depth(rule.path), default=None)
    return best.importance if best else IMPORTANCE_NORMAL


def apply_rules(files: Iterable[FileInfo], rules: Iterable[ImportanceRule] = ()) -> tuple[FileInfo, ...]:
    rules = tuple(rules)
    return tuple(replace(f, importance=resolve_importance(f.path, rules)) for f in files)
