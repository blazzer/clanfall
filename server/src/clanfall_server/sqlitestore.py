"""SQLite profile store."""

import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from clanfall_server.connection import open_connection
from clanfall_server.factions import Faction, Trait
from clanfall_server.naming import normalize_name
from clanfall_server.profile import Profile
from clanfall_server.repository import MISSING, ConflictError, ProfileStore
from clanfall_server.sql import sql

SCHEMA_VERSION = 1


class SqliteStore(ProfileStore):
    """Profiles in a SQLite file. Names are unique."""

    def __init__(self, path: Path) -> None:
        self.path = Path(path)
        self._ensure_schema()

    def add(self, item: Profile) -> None:
        query, params = sql(
            t"""
            INSERT INTO profiles (name, faction, traits, settings, friend, saved_at)
            VALUES ({item.name}, {item.faction}, {item.traits or Trait(0)},
                    {json.dumps(dict(item.settings), sort_keys=True)},
                    {_friend_name(item)}, {datetime.now(UTC)})
            """
        )
        try:
            with open_connection(self.path) as connection:
                with connection:
                    connection.execute(query, params)
        except sqlite3.IntegrityError as exc:
            raise ConflictError(item.name) from exc

    def upsert(self, item: Profile) -> None:
        query, params = sql(
            t"""
            INSERT INTO profiles (name, faction, traits, settings, friend, saved_at)
            VALUES ({item.name}, {item.faction}, {item.traits or Trait(0)},
                    {json.dumps(dict(item.settings), sort_keys=True)},
                    {_friend_name(item)}, {datetime.now(UTC)})
            ON CONFLICT(name) DO UPDATE SET
                faction = excluded.faction,
                traits = excluded.traits,
                settings = excluded.settings,
                friend = excluded.friend,
                saved_at = excluded.saved_at
            """
        )
        with open_connection(self.path) as connection:
            with connection:
                connection.execute(query, params)

    def get(
        self, key: str, default: Profile | None | MISSING = MISSING
    ) -> Profile | None:
        name = normalize_name(key)
        query, params = sql(
            t"""
            SELECT name, faction, traits, settings, friend, saved_at
            FROM profiles WHERE name = {name}
            """
        )
        with open_connection(self.path) as connection:
            row = connection.execute(query, params).fetchone()
        if row is None:
            if default is MISSING:
                raise KeyError(name)
            return default
        return _profile_from_row(row)

    def remove(self, key: str) -> None:
        name = normalize_name(key)
        query, params = sql(t"DELETE FROM profiles WHERE name = {name}")
        with open_connection(self.path) as connection:
            with connection:
                cursor = connection.execute(query, params)
                deleted = cursor.rowcount
        if deleted == 0:
            raise KeyError(name)

    def all(self) -> list[Profile]:
        query, params = sql(
            t"""
            SELECT name, faction, traits, settings, friend, saved_at
            FROM profiles ORDER BY name
            """
        )
        with open_connection(self.path) as connection:
            rows = connection.execute(query, params).fetchall()
        return [_profile_from_row(row) for row in rows]

    def _ensure_schema(self) -> None:
        with open_connection(self.path) as connection:
            with connection:
                connection.execute(
                    "CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)"
                )
                row = connection.execute(
                    "SELECT version FROM schema_version"
                ).fetchone()
                if row is None:
                    connection.execute(
                        "INSERT INTO schema_version (version) VALUES (?)",
                        (SCHEMA_VERSION,),
                    )
                    connection.execute(
                        """
                        CREATE TABLE profiles (
                            name TEXT PRIMARY KEY,
                            faction FACTION NOT NULL,
                            traits TRAIT NOT NULL,
                            settings TEXT NOT NULL,
                            friend TEXT,
                            saved_at TIMESTAMP NOT NULL
                        )
                        """
                    )
                elif int(row["version"]) != SCHEMA_VERSION:
                    raise ValueError(f"unsupported schema version {row['version']}")


def _friend_name(item: Profile) -> str | None:
    if item.friend is None:
        return None
    return str(item.friend.name)


def _profile_from_row(row: sqlite3.Row) -> Profile:
    settings_raw = json.loads(str(row["settings"]))
    if not isinstance(settings_raw, dict):
        raise ValueError("settings must be an object")
    settings = {str(key): str(value) for key, value in settings_raw.items()}
    faction = row["faction"]
    traits = row["traits"]
    if not isinstance(faction, Faction):
        faction = Faction(str(faction))
    if not isinstance(traits, Trait):
        traits = Trait(int(traits))
    return Profile(
        name=str(row["name"]),
        faction=faction,
        traits=traits,
        settings=settings,
    )
