"""Repository behaviour, parametrized by store kind."""

from collections.abc import Callable

import pytest

from clanfall_server import (
    MISSING,
    ConflictError,
    Faction,
    Profile,
    ProfileStore,
    Repository,
    Trait,
)
from helpers import make_profile


def test_round_trip_keeps_faction_traits_and_settings(
    store_factory: Callable[[], ProfileStore],
) -> None:
    store = store_factory()
    traits = Trait.LOYAL | Trait.WARY
    store.add(make_profile("ada", Faction.DOGS, traits, {"hints": "auto"}))
    found = store_factory().get("ada")
    assert isinstance(found, Profile)
    assert found.name == "ADA"
    assert found.faction is Faction.DOGS
    assert found.traits == traits
    assert found.settings["hints"] == "auto"
    assert isinstance(found.settings, frozendict)


def test_get_uses_missing_not_none(store_factory: Callable[[], ProfileStore]) -> None:
    store = store_factory()
    store.add(make_profile())
    assert isinstance(store.get("ADA"), Profile)
    with pytest.raises(KeyError):
        store.get("BOB")
    assert store.get("BOB", None) is None
    assert store.get("BOB", 0) == 0
    with pytest.raises(KeyError):
        store.get("BOB", MISSING)


def test_duplicate_name_conflicts_and_leaves_the_store(
    store_factory: Callable[[], ProfileStore],
) -> None:
    store = store_factory()
    store.add(make_profile("ada", settings={"hints": "auto"}))
    with pytest.raises(ConflictError):
        store.add(make_profile("ADA", settings={"hints": "off"}))
    found = store.get("ada")
    assert isinstance(found, Profile)
    assert found.settings["hints"] == "auto"


def test_upsert_inserts_or_replaces_by_name(
    store_factory: Callable[[], ProfileStore],
) -> None:
    store = store_factory()
    store.upsert(make_profile("ada", Faction.DOGS, settings={"hints": "auto"}))
    inserted = store.get("ADA")
    assert isinstance(inserted, Profile)
    assert inserted.faction is Faction.DOGS
    assert inserted.settings["hints"] == "auto"

    store.upsert(make_profile("ADA", Faction.CATS, Trait.BRAVE, {"hints": "off"}))
    replaced = store.get("ada")
    assert isinstance(replaced, Profile)
    assert replaced.name == "ADA"
    assert replaced.faction is Faction.CATS
    assert replaced.traits == Trait.BRAVE
    assert replaced.settings["hints"] == "off"
    assert [profile.name for profile in store.all()] == ["ADA"]

    store.add(make_profile("bob"))
    store.upsert(make_profile("ada", settings={"hints": "auto"}))
    assert [profile.name for profile in store.all()] == ["ADA", "BOB"]
    with pytest.raises(ConflictError):
        store.add(make_profile("ADA"))


def test_all_is_sorted_copy_and_remove_matches_any_case(
    store_factory: Callable[[], ProfileStore],
) -> None:
    store = store_factory()
    store.add(make_profile("bob"))
    store.add(make_profile("ada"))
    names = store.all()
    assert [profile.name for profile in names] == ["ADA", "BOB"]
    names.clear()
    assert [profile.name for profile in store.all()] == ["ADA", "BOB"]
    store.remove("bob")
    with pytest.raises(KeyError):
        store.get("BOB")
    assert [profile.name for profile in store.all()] == ["ADA"]


def test_remove_missing_raises(store_factory: Callable[[], ProfileStore]) -> None:
    store = store_factory()
    with pytest.raises(KeyError):
        store.remove("ada")


def test_bad_key_is_a_name_error(store_factory: Callable[[], ProfileStore]) -> None:
    store = store_factory()
    with pytest.raises(ValueError):
        store.get("ab")
    with pytest.raises(ValueError):
        store.remove("no")


def test_store_matches_the_protocol(store_factory: Callable[[], ProfileStore]) -> None:
    store = store_factory()
    assert {"add", "upsert", "get", "remove", "all"} <= set(Repository.__protocol_attrs__)
    assert isinstance(store, Repository)
    assert isinstance(store, ProfileStore)


def test_incomplete_store_cannot_be_constructed() -> None:
    class Partial(ProfileStore):
        pass

    with pytest.raises(TypeError):
        Partial()


def test_store_without_upsert_cannot_be_constructed() -> None:
    class NoUpsert(ProfileStore):
        def add(self, profile: Profile) -> None:
            return None

        def get(self, name: str, default: object = MISSING) -> object:
            return default

        def remove(self, name: str) -> None:
            return None

        def all(self) -> list[Profile]:
            return []

    with pytest.raises(TypeError):
        NoUpsert()
