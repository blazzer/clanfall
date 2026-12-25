"""Store kinds shared by the repository tests.

CF1 registers ``text``. CF2 adds ``sqlite``. The tests in ``test_store.py``
stay as they are.
"""

from collections.abc import Callable
from pathlib import Path

import pytest

from clanfall_server import ProfileStore, SqliteStore, TextStore


@pytest.fixture(params=["text", "sqlite"])
def store_factory(
    request: pytest.FixtureRequest, tmp_path: Path
) -> Callable[[], ProfileStore]:
    if request.param == "text":
        path = tmp_path / "profiles.jsonl"
        return lambda: TextStore(path)
    if request.param == "sqlite":
        path = tmp_path / "profiles.db"
        return lambda: SqliteStore(path)
    raise AssertionError(request.param)
