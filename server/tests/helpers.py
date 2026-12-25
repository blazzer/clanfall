"""Shared profile builder for the store tests."""

from clanfall_server import Faction, Profile, Trait


def make_profile(
    name: str = "ada",
    faction: Faction | None = None,
    traits: Trait | None = None,
    settings: dict[str, str] | None = None,
) -> Profile:
    if faction is None:
        faction = Faction.CATS
    if traits is None:
        traits = Trait(0)
    return Profile(name=name, faction=faction, traits=traits, settings=settings)
