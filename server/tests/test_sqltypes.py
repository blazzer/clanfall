"""Enum, Flag, and datetime round-trips through sqlite3 adapters."""

import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from clanfall_server import Faction, SqliteStore, Trait
from clanfall_server.sqltypes import register_types
from helpers import make_profile


def test_trait_combination_survives_save_and_load(tmp_path: Path) -> None:
    store = SqliteStore(tmp_path / "profiles.db")
    traits = Trait.LOYAL | Trait.BRAVE
    store.add(make_profile("ada", traits=traits))
    found = store.get("ada")
    assert found is not None
    assert found.traits == traits
    assert Trait.LOYAL in found.traits
    assert Trait.BRAVE in found.traits


def test_faction_and_trait_adapters_round_trip() -> None:
    register_types()
    connection = sqlite3.connect(":memory:", detect_types=sqlite3.PARSE_DECLTYPES)
    try:
        connection.execute("CREATE TABLE sample (faction FACTION, traits TRAIT)")
        connection.execute(
            "INSERT INTO sample (faction, traits) VALUES (?, ?)",
            (Faction.DOGS, Trait.LOYAL | Trait.WARY),
        )
        row = connection.execute("SELECT faction, traits FROM sample").fetchone()
    finally:
        connection.close()
    assert row is not None
    assert row[0] is Faction.DOGS
    assert row[1] == Trait.LOYAL | Trait.WARY


def test_aware_datetime_is_stored_as_utc_iso() -> None:
    register_types()
    local = datetime(2026, 12, 24, 20, 0, tzinfo=ZoneInfo("America/Edmonton"))
    assert local.tzinfo is not None
    connection = sqlite3.connect(":memory:", detect_types=sqlite3.PARSE_DECLTYPES)
    try:
        connection.execute("CREATE TABLE sample (saved_at TIMESTAMP)")
        connection.execute("INSERT INTO sample (saved_at) VALUES (?)", (local,))
        stored = connection.execute("SELECT typeof(saved_at), saved_at FROM sample").fetchone()
        raw = connection.execute("SELECT CAST(saved_at AS TEXT) FROM sample").fetchone()
    finally:
        connection.close()
    assert stored is not None
    assert raw is not None
    assert stored[0] == "text"
    assert raw[0] == local.astimezone(UTC).isoformat()
    loaded = stored[1]
    assert isinstance(loaded, datetime)
    assert loaded.tzinfo is not None
    assert loaded == local.astimezone(UTC)


def test_naive_datetime_is_rejected() -> None:
    register_types()
    connection = sqlite3.connect(":memory:")
    try:
        with pytest.raises(ValueError, match="timezone-aware"):
            connection.execute(
                "SELECT ?",
                (datetime(2026, 12, 24, 20, 0),),
            )
    finally:
        connection.close()
