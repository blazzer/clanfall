"""SQLite schema, uniqueness, and connection lifetime."""

import sqlite3
from pathlib import Path

import pytest

from clanfall_server import ConflictError, SqliteStore
from clanfall_server.connection import open_connection
from helpers import make_profile


def test_schema_version_and_profiles_table_exist(tmp_path: Path) -> None:
    path = tmp_path / "profiles.db"
    SqliteStore(path)
    with open_connection(path) as connection:
        version = connection.execute("SELECT version FROM schema_version").fetchone()
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }
    assert version is not None
    assert int(version[0]) == 1
    assert "schema_version" in tables
    assert "profiles" in tables


def test_duplicate_insert_is_a_conflict(tmp_path: Path) -> None:
    store = SqliteStore(tmp_path / "profiles.db")
    store.add(make_profile("ada", settings={"hints": "auto"}))
    with pytest.raises(ConflictError):
        store.add(make_profile("ADA", settings={"hints": "off"}))
    found = store.get("ada")
    assert found is not None
    assert found.settings["hints"] == "auto"


def test_quoted_setting_is_stored_safely(tmp_path: Path) -> None:
    store = SqliteStore(tmp_path / "profiles.db")
    store.add(make_profile("ada", settings={"note": "O'Brien"}))
    found = store.get("ADA")
    assert found is not None
    assert found.settings["note"] == "O'Brien"


def test_connection_closes_after_the_context(tmp_path: Path) -> None:
    path = tmp_path / "profiles.db"
    with open_connection(path) as connection:
        connection.execute("CREATE TABLE sample (id INTEGER)")
        connection.execute("INSERT INTO sample (id) VALUES (1)")
    with pytest.raises(sqlite3.ProgrammingError):
        connection.execute("SELECT id FROM sample")
