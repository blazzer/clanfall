"""singledispatch JSON conversion, encoder, and decode helpers."""

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from clanfall_server import Faction, Profile, Trait
from clanfall_server.jsoncodec import (
    ClanfallJSONEncoder,
    decode_datetime,
    decode_flag,
    decode_path,
    decode_strenum,
    profile_from_jsonable,
    to_jsonable,
)


@dataclass(frozen=True)
class Stamp:
    when: datetime
    path: Path


def test_to_jsonable_datetime_path_enum_flag_and_dataclass() -> None:
    when = datetime(2026, 12, 26, 21, 0, tzinfo=UTC)
    stamp = Stamp(when=when, path=Path("saves") / "ada.json")
    payload = to_jsonable(stamp)
    assert payload == {
        "when": when.isoformat(),
        "path": "saves/ada.json",
    }
    assert to_jsonable(Faction.DOGS) == "dogs"
    assert to_jsonable(Trait.LOYAL | Trait.BRAVE) == (Trait.LOYAL | Trait.BRAVE).value
    assert isinstance(to_jsonable(Trait.LOYAL | Trait.BRAVE), int)


def test_to_jsonable_rejects_naive_datetime() -> None:
    with pytest.raises(ValueError, match="timezone-aware"):
        to_jsonable(datetime(2026, 12, 26, 21, 0))


def test_to_jsonable_profile_uses_public_record() -> None:
    profile = Profile(
        "ada",
        Faction.CATS,
        Trait.WARY,
        {"hints": "auto"},
        friend=Profile("bob"),
    )
    payload = to_jsonable(profile)
    assert payload == {
        "name": "ADA",
        "faction": "cats",
        "traits": Trait.WARY.value,
        "settings": {"hints": "auto"},
        "friend": "BOB",
    }


def test_encoder_uses_to_jsonable() -> None:
    when = datetime(2026, 12, 26, 14, 0, tzinfo=ZoneInfo("America/Edmonton"))
    text = json.dumps(
        {"stamp": Stamp(when=when, path=Path("a/b")), "side": Faction.CATS},
        cls=ClanfallJSONEncoder,
        sort_keys=True,
    )
    loaded = json.loads(text)
    assert loaded["side"] == "cats"
    assert loaded["stamp"]["path"] == "a/b"
    assert loaded["stamp"]["when"] == when.isoformat()


def test_decode_flag_from_int_and_strenum_by_value() -> None:
    traits = decode_flag(Trait, (Trait.LOYAL | Trait.WARY).value)
    assert traits == Trait.LOYAL | Trait.WARY
    assert decode_strenum(Faction, "dogs") is Faction.DOGS
    with pytest.raises(TypeError):
        decode_flag(Trait, "3")
    with pytest.raises(ValueError):
        decode_strenum(Faction, "DOGS")


def test_decode_datetime_and_path() -> None:
    when = datetime(2026, 12, 26, 21, 0, tzinfo=UTC)
    assert decode_datetime(when.isoformat()) == when
    assert decode_path("saves/ada.json") == Path("saves/ada.json")
    with pytest.raises(ValueError, match="timezone-aware"):
        decode_datetime("2026-12-26T21:00:00")


def test_profile_from_jsonable_round_trip() -> None:
    original = Profile("ada", Faction.DOGS, Trait.BRAVE, {"hints": "off"})
    restored = profile_from_jsonable(to_jsonable(original))
    assert restored.name == "ADA"
    assert restored.faction is Faction.DOGS
    assert restored.traits == Trait.BRAVE
    assert restored.settings["hints"] == "off"
    assert restored.friend is None
