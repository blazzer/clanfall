"""Named logger, PIN redaction, millisecond formatter, ContextVar Token."""

import logging
from pathlib import Path

from flask.testing import FlaskClient

from clanfall_server.api import create_app
from clanfall_server.pins import MemoryPinBook
from clanfall_server.reqlog import (
    LOGGER,
    LOGGER_NAME,
    REQUEST_ID,
    MsFormatter,
    PinRedactFilter,
    enter_request,
    exit_request,
)
from clanfall_server.textstore import TextStore


def test_logger_is_named() -> None:
    assert LOGGER.name == LOGGER_NAME
    assert LOGGER_NAME == "clanfall.api"


def test_pin_filter_redacts_pin_fields() -> None:
    record = logging.LogRecord(
        LOGGER_NAME,
        logging.INFO,
        __file__,
        1,
        "X-Pin=%s pin=%s",
        ("1234", "9999"),
        None,
    )
    assert PinRedactFilter().filter(record) is True
    rendered = record.getMessage()
    assert "1234" not in rendered
    assert "9999" not in rendered
    assert "****" in rendered


def test_formatter_includes_milliseconds() -> None:
    tokens = enter_request("abc123")
    try:
        record = logging.LogRecord(
            LOGGER_NAME, logging.INFO, __file__, 1, "GET /export", (), None
        )
        text = MsFormatter("%(request_id)s %(duration_ms).1fms %(message)s").format(
            record
        )
        assert text.startswith("abc123 ")
        assert "ms GET /export" in text
        duration = float(text.split()[1].removesuffix("ms"))
        assert duration >= 0.0
    finally:
        exit_request(tokens)
    assert REQUEST_ID.get(None) is None


def test_request_log_redacts_header_pin(tmp_path: Path, caplog) -> None:
    store = TextStore(tmp_path / "profiles.jsonl")
    pins = MemoryPinBook()
    client: FlaskClient = create_app(store, pins).test_client()
    created = client.put(
        "/profiles/ada", json={"faction": "cats", "pin": "1234"}
    )
    assert created.status_code == 201
    with caplog.at_level(logging.INFO, logger=LOGGER_NAME):
        opened = client.get("/profiles/ada", headers={"X-Pin": "1234"})
    assert opened.status_code == 200
    joined = "\n".join(record.getMessage() for record in caplog.records)
    assert "1234" not in joined
    assert "****" in joined
    assert REQUEST_ID.get(None) is None
