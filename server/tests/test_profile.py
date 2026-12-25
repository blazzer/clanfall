"""Frozen profile, settings snapshot, deferred annotations."""

from dataclasses import FrozenInstanceError
from pathlib import Path

import pytest

from clanfall_server import Faction, Name, Profile, Trait, profile_annotations


def test_constructor_goes_through_the_name_descriptor(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[object] = []
    original = Name.__set__

    def spy(self: Name, obj: object, value: object) -> None:
        seen.append(value)
        original(self, obj, value)

    monkeypatch.setattr(Name, "__set__", spy)
    profile = Profile("ada", Faction.CATS)
    assert seen == ["ada"]
    assert profile.name == "ADA"
    assert profile._name == "ADA"
    assert isinstance(Profile.name, Name)


def test_assignment_is_frozen() -> None:
    profile = Profile("ada", Faction.CATS)
    with pytest.raises(FrozenInstanceError):
        profile.name = "BOB"  # type: ignore[misc]


def test_bad_name_is_rejected() -> None:
    with pytest.raises(ValueError):
        Profile("ab", Faction.CATS)


def test_settings_snapshot_is_a_detached_frozendict() -> None:
    raw = {"hints": "auto"}
    profile = Profile("ada", Faction.CATS, settings=raw)
    raw["hints"] = "off"
    raw["volume"] = "1"
    assert profile.settings == frozendict(hints="auto")
    assert isinstance(profile.settings, frozendict)
    with pytest.raises(TypeError):
        profile.settings["hints"] = "off"  # type: ignore[index]
    assert hash(profile.settings) == hash(frozendict(hints="auto"))


def test_defaults_and_record_round_trip() -> None:
    traits = Trait.LOYAL | Trait.BRAVE
    profile = Profile("ada", Faction.DOGS, traits, {"hints": "auto"})
    assert profile.traits == traits
    assert profile.friend is None
    record = profile.to_record()
    assert record == {
        "name": "ADA",
        "faction": "dogs",
        "traits": traits.value,
        "settings": {"hints": "auto"},
        "friend": None,
    }
    assert Profile.from_record(record) == profile

    friend = Profile("bob", Faction.CATS)
    linked = Profile("ada", Faction.DOGS, traits, {"hints": "auto"}, friend=friend)
    assert linked.to_record()["friend"] == "BOB"


def test_friend_annotation_resolves_without_quotes() -> None:
    from clanfall_server import profile as profile_module

    text = Path(profile_module.__file__ or "").read_text(encoding="utf-8")
    assert "friend: Profile | None" in text
    assert 'friend: "Profile"' not in text
    annotations = profile_annotations()
    assert annotations["friend"] == (Profile | None)
    assert profile_annotations() is annotations
