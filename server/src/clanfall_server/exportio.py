"""JSON-lines profile export and import."""

from __future__ import annotations

from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass
from pathlib import Path

from clanfall_server.naming import normalize_name
from clanfall_server.profile import Profile
from clanfall_server.repository import ProfileStore
import json

@dataclass(frozen=True, slots=True)
class SaveRecord:
    """One imported save, with nested data already flattened."""

    name: str
    data: dict[str, object]


def flatten_save(
    data: Mapping[str, object], prefix: str = ""
) -> dict[str, object]:
    """Flatten a nested mapping to dotted keys."""
    result = {}
    for key, value in data.items():
        if prefix:
            new_key = f"{prefix}.{key}"
        else:
            new_key = key
        if isinstance(value, Mapping):
            result.update(flatten_save(value, new_key))
        else:
            result[new_key] = value
    return result


def export_lines(store: ProfileStore) -> Iterator[str]:
    """Yield one JSON line per profile, including the trailing newline."""
    for profile in sorted(store.all(), key=lambda x: str(x.name).upper()):
        data = profile.to_record()
        data["kind"] = "profile"
        yield json.dumps(data, ensure_ascii=False) + "\n"
    

def export_text(store: ProfileStore) -> str:
    """Return the full export body."""
    return "".join(export_lines(store))


def write_export(path: Path, store: ProfileStore) -> None:
    """Write the export file. UTF-8 is the default when encoding is omitted."""
    with open(path, "w", encoding="utf-8") as file:
        file.write(export_text(store))


def read_lines(path: Path) -> list[str]:
    """Read a JSON-lines file. UTF-8 is the default when encoding is omitted."""
    with open(path, "r", encoding="utf-8") as file:
        return file.readlines()


def parse_record(raw: object) -> Profile | SaveRecord:
    """Dispatch one decoded JSON value by record kind."""
    match raw:
        case {"kind": "profile", **fields}:
            payload = {str(key): value for key, value in fields.items()}
            return Profile.from_record(payload)
        case {"kind": "save","name":str(name), "data":dict(data)}:
            nested = {str(key): value for key, value in data.items()}
            return SaveRecord(name=normalize_name(name), data=flatten_save(nested))
        case _:
            raise ValueError("bad shape")


def parse_import_lines(
    lines: Iterable[str],
) -> tuple[list[Profile | SaveRecord], list[dict[str, object]]]:
    """Parse JSON lines. Bad lines go to the error list; good lines continue."""
    profiles: list[Profile | SaveRecord] = []
    errors: list[dict[str, object]] = []
    for index, line in enumerate(lines, start=1):
        text = line.strip()
        if not text:
            continue
        try:
            record = parse_record(json.loads(text))
            profiles.append(record)
        except (json.JSONDecodeError, TypeError, ValueError, KeyError) as exc:
            errors.append({"line": index, "error": str(exc)})
    return (profiles, errors)


def apply_import(
    store: ProfileStore, records: Iterable[Profile | SaveRecord]
) -> tuple[int, dict[str, dict[str, object]]]:
    """Write profiles and collect flattened saves."""
    profiles_written = 0
    saves_written = {}
    for record in records:
        if isinstance(record, Profile):
            store.upsert(record)
            profiles_written += 1
        elif isinstance(record, SaveRecord):
            saves_written[record.name] = flatten_save(record.data)
            profiles_written += 1
    return (profiles_written, saves_written)
