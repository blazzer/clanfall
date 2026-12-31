"""PIN rate limit on the Flask API."""

from pathlib import Path

from clanfall_server.api import create_app
from clanfall_server.pins import MemoryPinBook
from clanfall_server.ratelimit import PinAttemptLimiter, SlidingWindow
from clanfall_server.textstore import TextStore


def test_pin_attempts_are_rate_limited(tmp_path: Path) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    pins = MemoryPinBook()
    limiter = PinAttemptLimiter(
        SlidingWindow(limit=2, window=60.0),
        SlidingWindow(limit=2, window=60.0),
    )
    client = create_app(store, pins, limiter).test_client()
    created = client.put(
        "/profiles/ada", json={"faction": "cats", "pin": "1234"}
    )
    assert created.status_code == 201
    assert client.get("/profiles/ada", headers={"X-Pin": "0000"}).status_code == 401
    assert client.get("/profiles/ada", headers={"X-Pin": "0000"}).status_code == 401
    blocked = client.get("/profiles/ada", headers={"X-Pin": "1234"})
    assert blocked.status_code == 429
    assert blocked.get_json() == {"error": "too many pin attempts"}
