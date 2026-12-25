"""StrEnum, Flag, and an episode enum built with the functional API."""

import json
from enum import Enum
from pathlib import Path

import pytest

from clanfall_server import Faction, Trait, episode_factions

FIXTURE = Path(__file__).parent / "fixtures" / "episode.json"
APPROVED = (
    Path(__file__).resolve().parents[2] / "episodes" / "approved" / "island-standoff.json"
)


def test_faction_values_come_from_auto() -> None:
    assert Faction.CATS == "cats"
    assert Faction.DOGS == "dogs"
    assert isinstance(Faction.CATS, str)
    assert Faction.CATS.value == "cats"
    assert Faction("dogs") is Faction.DOGS


def test_traits_combine_and_round_trip_as_int() -> None:
    combined = Trait.LOYAL | Trait.BRAVE
    assert Trait.LOYAL in combined
    assert Trait.WARY not in combined
    assert isinstance(combined.value, int)
    assert Trait(combined.value) == combined
    assert combined != Trait.LOYAL


def test_episode_factions_use_the_functional_api() -> None:
    episode = episode_factions(FIXTURE)
    assert episode.__name__ == "EpisodeFaction"
    assert issubclass(episode, Enum)
    assert [member.name for member in episode] == ["PLAYER", "FAR_MARSH"]
    assert episode.PLAYER.value == "player"
    assert episode.FAR_MARSH.value == "far-marsh"
    assert episode("far-marsh") is episode.FAR_MARSH
    assert episode["PLAYER"] is episode.PLAYER


def test_duplicate_faction_id_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "dup.json"
    path.write_text(
        json.dumps({"factions": [{"id": "player"}, {"id": "player"}]}),
        encoding="utf-8",
    )
    with pytest.raises(ValueError):
        episode_factions(path)


def test_missing_factions_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "empty.json"
    path.write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError):
        episode_factions(path)


@pytest.mark.skipif(not APPROVED.is_file(), reason="approved episode is not beside this checkout")
def test_approved_episode_factions() -> None:
    episode = episode_factions(APPROVED)
    assert episode.PLAYER.value == "player"
    assert episode.RIVAL.value == "rival"
    assert episode.ISLAND.value == "island"
