"""Flask profile API: factory, PIN, and status codes."""

from collections.abc import Callable
from pathlib import Path

import pytest
from flask.testing import FlaskClient

from clanfall_server import ConflictError, Profile, ProfileStore, SqliteStore, TextStore
from clanfall_server.api import create_app
from clanfall_server.pins import MemoryPinBook
from helpers import make_profile


@pytest.fixture(params=["text", "sqlite"])
def store(request: pytest.FixtureRequest, tmp_path: Path) -> ProfileStore:
    if request.param == "text":
        return TextStore(tmp_path / "profiles.jsonl")
    if request.param == "sqlite":
        return SqliteStore(tmp_path / "profiles.db")
    raise AssertionError(request.param)


@pytest.fixture
def pins() -> MemoryPinBook:
    return MemoryPinBook()


@pytest.fixture
def client(store: ProfileStore, pins: MemoryPinBook) -> FlaskClient:
    return create_app(store, pins).test_client()


def _put(
    client: FlaskClient,
    name: str,
    body: dict[str, object],
    pin: str | None = None,
):
    headers = {"X-Pin": pin} if pin is not None else {}
    return client.put(f"/profiles/{name}", json=body, headers=headers)


def test_put_creates_and_get_returns_profile(client: FlaskClient) -> None:
    created = _put(
        client,
        "ada",
        {"faction": "dogs", "traits": 3, "settings": {"hints": "auto"}},
    )
    assert created.status_code == 201
    fetched = client.get("/profiles/ADA")
    assert fetched.status_code == 200
    assert fetched.get_json() == {
        "name": "ADA",
        "faction": "dogs",
        "traits": 3,
        "settings": {"hints": "auto"},
        "friend": None,
    }


def test_put_updates_existing_profile(client: FlaskClient) -> None:
    assert _put(client, "ada", {"faction": "cats"}).status_code == 201
    updated = _put(client, "ada", {"faction": "dogs", "traits": 1})
    assert updated.status_code == 200
    assert client.get("/profiles/ada").get_json()["faction"] == "dogs"


def test_delete_removes_profile(client: FlaskClient) -> None:
    assert _put(client, "ada", {"faction": "cats"}).status_code == 201
    deleted = client.delete("/profiles/ada")
    assert deleted.status_code == 204
    assert client.get("/profiles/ada").status_code == 404


def test_missing_profile_is_404(client: FlaskClient) -> None:
    assert client.get("/profiles/ada").status_code == 404
    assert client.delete("/profiles/ada").status_code == 404


def test_bad_name_and_bad_json_are_400(client: FlaskClient) -> None:
    assert client.get("/profiles/ab").status_code == 400
    assert _put(client, "ada", {"faction": "wolves"}).status_code == 400
    assert client.put("/profiles/ada", data="{", content_type="application/json").status_code == 400
    assert _put(client, "ada", {"faction": "cats", "extra": True}).status_code == 400


def test_pin_is_required_after_it_is_set(client: FlaskClient) -> None:
    created = _put(client, "ada", {"faction": "cats", "pin": "1234"})
    assert created.status_code == 201
    assert "pin" not in created.get_json()
    assert client.get("/profiles/ada").status_code == 401
    assert client.get("/profiles/ada", headers={"X-Pin": "0000"}).status_code == 401
    opened = client.get("/profiles/ada", headers={"X-Pin": "1234"})
    assert opened.status_code == 200
    assert _put(client, "ada", {"faction": "dogs"}).status_code == 401
    assert _put(client, "ada", {"faction": "dogs"}, pin="1234").status_code == 200
    assert client.delete("/profiles/ada").status_code == 401
    assert client.delete("/profiles/ada", headers={"X-Pin": "1234"}).status_code == 204


def test_create_conflict_is_409(tmp_path: Path, pins: MemoryPinBook) -> None:
    class RacingStore(ProfileStore):
        def add(self, item: Profile) -> None:
            raise ConflictError(item.name)

        def upsert(self, item: Profile) -> None:
            return None

        def get(
            self, key: str, default: Profile | None = None
        ) -> Profile | None:
            return default

        def remove(self, key: str) -> None:
            raise KeyError(key)

        def all(self) -> list[Profile]:
            return []

    client = create_app(RacingStore(), pins).test_client()
    response = _put(client, "ada", {"faction": "cats"})
    assert response.status_code == 409


def test_factory_uses_the_injected_store(store: ProfileStore, pins: MemoryPinBook) -> None:
    store.add(make_profile("ada"))
    client = create_app(store, pins).test_client()
    assert client.get("/profiles/ada").status_code == 200
