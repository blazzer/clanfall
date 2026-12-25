"""Fixed sides, companion traits, and factions read from an episode file."""

from enum import Enum, Flag, StrEnum, auto
import json
from pathlib import Path
import re
from typing import cast

class Faction(StrEnum):
    """Which side a profile plays."""
    CATS = auto()
    DOGS = auto()

class Trait(Flag):
    """Companion traits that can be combined."""
    LOYAL = auto()
    BRAVE = auto()
    WARY = auto()


def episode_factions(path: Path) -> type[Enum]:
    """Build an enum named EpisodeFaction from an episode JSON file."""
    with open(path, "r") as file:
        data = json.load(file)
    if "factions" not in data:
        raise ValueError("factions not found in episode JSON file")
    try:
        seen: set[str] = set()
        members: list[tuple[str, str]] = []
        for faction in data["factions"]:
            id = toValidPublicName(faction["id"])
            if id in seen:
                raise ValueError("Duplicate definition")
            seen.add(id)
            members.append((id, faction["id"]))
        return cast(type[Enum], Enum(
            "EpisodeFaction",
            members
        ))
    except KeyError as e:
        raise ValueError("factions must be a list of dictionaries with an 'id' key") from e
    except TypeError as e:
        raise ValueError("Duplicate definition") from e

def toValidPublicName(name: str) -> str:
    """Convert a public name to a valid internal name."""
    return re.sub(r"[^A-Za-z0-9]", "_", name).upper()
