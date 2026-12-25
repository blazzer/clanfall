"""TextStore file format and atomic replace. Not parametrized: SQLite has no text file."""

import json
from pathlib import Path

import pytest

from clanfall_server import Profile, TextStore
from clanfall_server import textstore as textstore_module
from helpers import make_profile


def test_missing_file_is_an_empty_store(tmp_path: Path) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    assert store.all() == []


def test_writes_json_lines_and_skips_blank_lines(tmp_path: Path) -> None:
    path = tmp_path / "profiles.jsonl"
    store = TextStore(path)
    store.add(make_profile("bob", settings={"volume": "1"}))
    store.add(make_profile("ada"))
    text = path.read_text(encoding="utf-8")
    assert text.endswith("\n")
    lines = [line for line in text.splitlines() if line]
    assert [json.loads(line)["name"] for line in lines] == ["ADA", "BOB"]
    path.write_text("\n" + text + "\n", encoding="utf-8")
    assert [profile.name for profile in TextStore(path).all()] == ["ADA", "BOB"]


def test_bad_line_names_its_number(tmp_path: Path) -> None:
    path = tmp_path / "profiles.jsonl"
    path.write_text("\nnot-json\n", encoding="utf-8")
    with pytest.raises(ValueError, match="line 2"):
        TextStore(path).all()


def test_failed_replace_keeps_the_file_and_clears_the_temp(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "profiles.jsonl"
    store = TextStore(path)
    store.add(make_profile("ada"))
    original = path.read_bytes()

    def boom(src: object, dst: object) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(textstore_module.os, "replace", boom)
    with pytest.raises(OSError):
        store.add(make_profile("bob"))
    assert path.read_bytes() == original
    assert [profile.name for profile in TextStore(path).all()] == ["ADA"]
    assert list(path.parent.iterdir()) == [path]


def test_failed_upsert_replace_keeps_the_previous_profile(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "profiles.jsonl"
    store = TextStore(path)
    store.add(make_profile("ada", settings={"hints": "auto"}))
    original = path.read_bytes()

    def boom(src: object, dst: object) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(textstore_module.os, "replace", boom)
    with pytest.raises(OSError):
        store.upsert(make_profile("ADA", settings={"hints": "off"}))
    assert path.read_bytes() == original
    found = TextStore(path).get("ada")
    assert isinstance(found, Profile)
    assert found.settings["hints"] == "auto"
    assert list(path.parent.iterdir()) == [path]
