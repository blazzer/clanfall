"""sqlite3 adapters and converters for profile values and aware datetimes."""

from datetime import datetime, timezone

from clanfall_server.factions import Faction, Trait
import sqlite3
from typing import Callable


def adapt_faction(faction: Faction) -> str:
    """Store a faction as its string value."""
    return str(faction)


def convert_faction(raw: bytes) -> Faction:
    """Load a faction from the stored string value."""
    return Faction(raw.decode("utf-8"))


def adapt_trait(trait: Trait) -> int:
    """Store a trait combination as its integer flag value."""
    return trait.value


def convert_trait(raw: bytes) -> Trait:
    """Load a trait combination from the stored integer."""
    return Trait(int(raw))


def is_aware(dt: datetime) -> bool:
    return dt.tzinfo is not None and dt.tzinfo.utcoffset(dt) is not None
def adapt_datetime(value: datetime) -> str:
    """Store a timezone-aware datetime as UTC ISO-8601 text."""
    if not is_aware(value):
        raise ValueError("Datetime must be timezone-aware")
    return value.astimezone(timezone.utc).isoformat()


def convert_datetime(raw: bytes) -> datetime:
    """Load a UTC ISO-8601 timestamp as an aware datetime."""
    return datetime.fromisoformat(raw.decode("utf-8"))


def adapt_type[T, V: (str, int)](
    cls: type[T],
    adapter: Callable[[T], V],
    converter: Callable[[bytes], T],
    name: str | None = None,
) -> None:
    sqlite3.register_adapter(cls, adapter)
    sqlite3.register_converter(name or cls.__name__, converter)

def register_types() -> None:
    """Register adapters and converters once for this process."""
    adapt_type(Faction, adapt_faction, convert_faction)
    adapt_type(Trait, adapt_trait, convert_trait)
    adapt_type(datetime, adapt_datetime, convert_datetime, name='TIMESTAMP')
