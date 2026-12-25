"""A saved player profile."""

from collections.abc import Mapping

from clanfall_server.factions import Faction, Trait
# 3.15 introduced frozendict
#from frozendict import frozendict
from dataclasses import dataclass
import annotationlib
from clanfall_server.naming import Name
from typing import cast

module_annotations: dict[str, object] | None = None

def profile_annotations() -> dict[str, object]:
    """Return Profile's evaluated annotations, reading them once."""
    global module_annotations
    if module_annotations is None:
        module_annotations = annotationlib.get_annotations(Profile)
    return module_annotations

@dataclass(frozen=True, slots=True)
class Profile:
    """One saved player."""
    _name: str
    faction: Faction 
    _settings: frozendict[str, str]
    name = Name()
    friend: Profile | None = None
    traits: Trait | None = None
    def __init__(
        self,
        name: object,
        faction: Faction | None = None,
        traits: Trait | None = None,
        settings: Mapping[str, str] | None = None,
        friend: Profile | None = None,
    ) -> None:
        Profile.name.__set__(self, name)
        #object.__setattr__(self.name, "_name", name)
        #object.__setattr__(self, "_name", name)
        object.__setattr__(self, "faction", faction)
        object.__setattr__(self, "traits", traits)
        if settings:
            object.__setattr__(self, "_settings", frozendict(settings))
        else:
            object.__setattr__(self, "_settings", frozendict())
        object.__setattr__(self, "friend", friend)

    def id(self) -> str:
        # Normalized name
        return str(self.name).upper()

    @property
    def settings(self) -> frozendict[str, str]:
        return self._settings   

    def to_record(self) -> dict[str, object]:
        """JSON-ready mapping of this profile."""
        return {
            "name": self.name,
            "faction": self.faction.value,
            "traits": self.traits.value if self.traits else None,
            "settings": self.settings,
            "friend": self.friend.name if self.friend else None,
        }

    @classmethod
    def from_record(cls, raw: Mapping[str, object]) -> Profile:
        """Build a profile from a record produced by to_record."""
        return cls(
            name=raw["name"],
            faction=Faction(str(raw["faction"])),
            traits=Trait(raw["traits"]) if raw["traits"] else None,
            settings=frozendict(cast(Mapping[str, str], raw["settings"])),
            friend=Profile(raw["friend"]) if raw["friend"] else None,
        )
