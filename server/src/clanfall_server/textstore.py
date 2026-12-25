"""JSON-lines profile file."""

from pathlib import Path

from clanfall_server.profile import Profile
from clanfall_server.naming import normalize_name
from clanfall_server.repository import MISSING, ProfileStore, ConflictError
import os
import json 
import tempfile
from typing import Iterable, List, cast


class TextStore(ProfileStore):
    """One profile per line in path."""

    def __init__(self, path: Path) -> None:
        self.path = Path(path)

    def add(self, item: Profile) -> None:
        self.update(item, addOnly=True)

    def upsert(self, item: Profile) -> None:   
        self.update(item, addOnly=False)

    def update(self, item: Profile, addOnly: bool = False) -> None:
        profiles = self.all()
        found = False
        for i, profile in enumerate(profiles):
            if profile.id() == item.id():
                if addOnly:
                    raise ConflictError(f"Profile {item.name} already exists")
                profiles[i] = item
                found = True
                break
        if not found:
            profiles.append(item)
        self.write_all_atomic(profiles)

    def get(self, key: str, default: Profile | None | MISSING = MISSING) -> Profile | None:
        profiles = self.all()
        search_id = normalize_name(key)
        for profile in profiles:
            if profile.name == search_id:
                return profile
        if default is not MISSING:
            return default
        raise KeyError(f"Profile {key} not found")

    def remove(self, key: str) -> None:
        profiles = self.all()
        search_id = normalize_name(key)
        for profile in profiles:
            if profile.name == search_id:
                profiles.remove(profile)
                self.write_all_atomic(profiles)
                return
        raise KeyError(f"Profile {key} not found")

    def all(self) -> list[Profile]:
        if not self.path.exists():
            return []
        records: List[Profile] = []
        lineNumber = 0
        with open(self.path, "r") as file:
            for line in file:
                stripped = line.strip()
                lineNumber += 1
                if not stripped:
                    continue
                try:    
                    profile = Profile.from_record(json.loads(stripped))
                    records.append(profile)
                except Exception as e:
                    raise ValueError(f"Error parsing line {lineNumber}: {e}")
        return records
    
    def write_all_atomic(self, profiles: Iterable[Profile]) -> None:
        fd, tmp_name = tempfile.mkstemp(dir=self.path.parent, prefix=self.path.name + ".", suffix=".tmp")
        tmp_path = Path(tmp_name)
        sorted_profiles = sorted(profiles, key=lambda x: str(x.name).upper())
        try:
            with os.fdopen(fd, "w") as file:
                for profile in sorted_profiles:
                    file.write(json.dumps(profile.to_record()) + "\n")
                file.flush()
                os.fsync(file.fileno())
            os.replace(tmp_path, self.path)
        except IOError as e:
            tmp_path.unlink(missing_ok=True)
            raise