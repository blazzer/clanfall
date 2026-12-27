"""Convert profile values to JSON and back."""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import is_dataclass
from datetime import datetime
from enum import Enum, Flag
from functools import singledispatch
from pathlib import Path

from clanfall_server.profile import Profile
from clanfall_server.sqltypes import is_aware


@singledispatch
def to_jsonable(obj: object) -> object:
    """Return a JSON-ready form of ``obj``."""
    if obj is None or isinstance(obj, (str, int, float, bool)):
        return obj
    if is_dataclass(obj) and not isinstance(obj, type):
        return {key: to_jsonable(value) for key, value in obj.__dict__.items()}
    if isinstance(obj, Mapping):
        return {str(key): to_jsonable(value) for key, value in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [to_jsonable(item) for item in obj]
    raise TypeError(f"cannot convert {type(obj).__name__} to JSON")


@to_jsonable.register
def _(obj: Enum) -> object:
    """Return a JSON-ready form of an Enum."""
    return obj.value


@to_jsonable.register
def _(obj: Flag) -> int:
    """Return a JSON-ready form of a Flag."""
    return int(obj.value)


@to_jsonable.register
def _(obj: Path) -> str:
    """Return a JSON-ready form of a Path."""
    return obj.as_posix()


@to_jsonable.register
def _(obj: Profile) -> object:
    """Return a JSON-ready form of a Profile."""
    return obj.to_record()


@to_jsonable.register
def _(value: datetime) -> str:
    """Return a JSON-ready form of a datetime."""
    if not is_aware(value):
        raise ValueError("Datetime must be timezone-aware")
    return value.isoformat()


class ClanfallJSONEncoder(json.JSONEncoder):
    """JSON encoder that delegates unknown values to ``to_jsonable``."""

    def default(self, o: object) -> object:
        return to_jsonable(o)


def decode_flag[F: Flag](enum_cls: type[F], raw: object) -> F:
    """Rebuild a Flag from the integer produced by ``to_jsonable``."""
    try:
        return enum_cls(raw)
    except ValueError as exc:
        raise TypeError(f"Invalid {enum_cls.__name__} value: {raw}") from exc


def decode_strenum[E: Enum](enum_cls: type[E], raw: object) -> E:
    """Rebuild a StrEnum from its stored value."""
    if not isinstance(raw, str):
        raise TypeError("StrEnum must be a string")
    return enum_cls(raw)


def decode_datetime(raw: object) -> datetime:
    """Rebuild a timezone-aware datetime from ISO-8601 text."""
    if not isinstance(raw, str):
        raise TypeError("Datetime must be a string")
    value = datetime.fromisoformat(raw)
    if not is_aware(value):
        raise ValueError("Datetime must be timezone-aware")
    return value


def decode_path(raw: object) -> Path:
    """Rebuild a Path from JSON text."""
    if not isinstance(raw, str):
        raise TypeError("Path must be a string")
    return Path(raw)


def profile_from_jsonable(raw: object) -> Profile:
    """Rebuild a Profile from ``to_jsonable`` output."""
    if not isinstance(raw, dict):
        raise TypeError("Profile must be a dictionary")
    return Profile.from_record(raw)
