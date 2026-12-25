"""Storage interface shared by the text file store and later backends."""

from abc import ABC, abstractmethod
from typing import Protocol, runtime_checkable
from clanfall_server.profile import Profile

MISSING = sentinel("MISSING")

class ConflictError(Exception):
    """Raised when a profile name is already stored."""

@runtime_checkable
class Repository[T](Protocol):
    """Structural store of T, keyed by a string.

    Operations: add, get, remove, all. An omitted get default is MISSING,
    which is not the same as None.
    """
    def add(self, item: T) -> None: ...
    def upsert(self, item: T) -> None: ...
    def get(self, key: str, default: Profile | None | MISSING = MISSING) -> Profile | None: ...
    def remove(self, key: str) -> None: ...
    def all(self) -> list[T]: ...

class ProfileStore(ABC):
    """Abstract repository of profiles, keyed by name."""
    @abstractmethod
    def add(self, profile: Profile) -> None:
        """Add a profile to the store."""
        pass

    @abstractmethod
    def upsert(self, profile: Profile) -> None:
        """Add or update a profile in the store."""
        pass

    @abstractmethod
    def get(self, name: str, default: Profile | None | MISSING = MISSING) -> Profile | None:
        """Get a profile from the store."""
        pass

    @abstractmethod
    def remove(self, name: str) -> None:
        """Remove a profile from the store."""
        pass

    @abstractmethod
    def all(self) -> list[Profile]:
        """Get all profiles from the store."""
        pass