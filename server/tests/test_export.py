"""Export generator, import match/case, flatten, UTF-8 files."""

import json
from pathlib import Path

from clanfall_server import Faction, Profile
from clanfall_server.api import create_app
from clanfall_server.exportio import (
    SaveRecord,
    apply_import,
    export_lines,
    flatten_save,
    parse_import_lines,
    parse_record,
    read_lines,
    write_export,
)
from clanfall_server.pins import MemoryPinBook
from clanfall_server.scores import ScoreBook
from clanfall_server.textstore import TextStore


def test_export_lines_is_a_generator(tmp_path: Path) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    store.add(Profile("ada", Faction.CATS, settings={"hints": "auto"}))
    store.add(Profile("bob", Faction.DOGS))
    lines = export_lines(store)
    first = next(lines)
    payload = json.loads(first)
    assert payload["kind"] == "profile"
    assert payload["name"] == "ADA"
    rest = list(lines)
    assert json.loads(rest[0])["name"] == "BOB"


def test_flatten_save_uses_dotted_keys() -> None:
    assert flatten_save({"progress": {"turn": 3, "card": {"id": "den"}}, "score": 9}) == {
        "progress.turn": 3,
        "progress.card.id": "den",
        "score": 9,
    }


def test_parse_record_match_and_bad_shape() -> None:
    profile = parse_record(
        {
            "kind": "profile",
            "name": "ada",
            "faction": "cats",
            "traits": 0,
            "settings": {},
            "friend": None,
        }
    )
    assert isinstance(profile, Profile)
    save = parse_record(
        {"kind": "save", "name": "ada", "data": {"progress": {"turn": 2}}}
    )
    assert save == SaveRecord(name="ADA", data={"progress.turn": 2})
    try:
        parse_record({"kind": "other"})
    except ValueError as exc:
        assert "bad shape" in str(exc)
    else:
        raise AssertionError("expected ValueError")


def test_import_collects_error_list() -> None:
    records, errors = parse_import_lines(
        [
            '{"kind":"profile","name":"ada","faction":"cats","traits":0,"settings":{},"friend":null}',
            '{"kind":"nope"}',
            "not-json",
        ]
    )
    assert len(records) == 1
    assert [item["line"] for item in errors] == [2, 3]


def test_get_export_and_post_import_round_trip(tmp_path: Path) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    store.add(Profile("ada", Faction.CATS, settings={"motto": "naïve"}))
    client = create_app(store, MemoryPinBook(), scores=ScoreBook()).test_client()
    exported = client.get("/export")
    assert exported.status_code == 200
    assert exported.mimetype == "application/x-ndjson"
    body = exported.get_data(as_text=True)
    assert "naïve" in body
    other = TextStore(tmp_path / "copy.jsonl")
    imported = create_app(other, MemoryPinBook()).test_client().post(
        "/import", data=body, content_type="application/x-ndjson"
    )
    assert imported.status_code == 200
    payload = imported.get_json()
    assert payload["imported"] == 1
    assert payload["errors"] == []
    assert other.get("ada").settings["motto"] == "naïve"


def test_non_ascii_round_trip_without_encoding_argument(tmp_path: Path) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    store.add(Profile("ada", Faction.DOGS, settings={"clan": "Мурзик"}))
    path = tmp_path / "export.jsonl"
    write_export(path, store)
    raw = path.read_bytes()
    assert "Мурзик".encode("utf-8") in raw
    lines = read_lines(path)
    records, errors = parse_import_lines(lines)
    assert errors == []
    restored = TextStore(tmp_path / "restored.jsonl")
    apply_import(restored, records)
    assert restored.get("ada").settings["clan"] == "Мурзик"


def test_import_save_flattens_and_feeds_top(tmp_path: Path) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    scores = ScoreBook()
    client = create_app(store, MemoryPinBook(), scores=scores).test_client()
    body = "\n".join(
        [
            '{"kind":"save","name":"ada","data":{"score":12,"progress":{"turn":4}}}',
            '{"kind":"save","name":"bob","data":{"score":30}}',
            '{"kind":"save","name":"cyn","data":{"score":7}}',
            '{"oops":true}',
        ]
    )
    response = client.post("/import", data=body)
    payload = response.get_json()
    assert payload["imported"] == 3
    assert payload["errors"][0]["line"] == 4
    assert payload["saves"]["ADA"]["progress.turn"] == 4
    top = client.get("/top?n=2").get_json()["top"]
    assert top == [{"name": "BOB", "score": 30}, {"name": "ADA", "score": 12}]
