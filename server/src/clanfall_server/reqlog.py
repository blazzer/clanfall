"""Request logging with PIN redaction and per-request timing."""

from __future__ import annotations

import logging
import time
from collections.abc import Mapping
from contextvars import ContextVar, Token
import re

LOGGER_NAME = "clanfall.api"
LOGGER = logging.getLogger(LOGGER_NAME)

REQUEST_ID: ContextVar[str] = ContextVar("clanfall_request_id")
STARTED_AT: ContextVar[float] = ContextVar("clanfall_started_at")
PIN_RE = re.compile(r"(\W|^)\d{4}(\W|$)")

class PinRedactFilter(logging.Filter):
    """Replace PIN field values in the log record with ``****``."""

    def filter(self, record: logging.LogRecord) -> bool:
        raw_args = record.args
        if raw_args is None:
            return True
        if isinstance(raw_args, Mapping):
            record.args = {
                key: _redact_pin_arg(value) for key, value in raw_args.items()
            }
            return True
        record.args = tuple(_redact_pin_arg(arg) for arg in raw_args)
        return True

class MsFormatter(logging.Formatter):
    """Format a record with request id and elapsed milliseconds."""

    def format(self, record: logging.LogRecord) -> str:
        record.request_id = REQUEST_ID.get("-")
        started = STARTED_AT.get(None)
        if started is None:
            record.duration_ms = 0.0
        else:
            record.duration_ms = (time.monotonic() - started) * 1000
        return super().format(record)


def enter_request(request_id: str) -> tuple[Token[str], Token[float]]:
    """Bind request ContextVars. Each Token is entered as a context manager."""
    request_token = REQUEST_ID.set(request_id)
    started_token = STARTED_AT.set(time.monotonic())
    return (request_token, started_token)


def exit_request(tokens: tuple[Token[str], Token[float]]) -> None:
    """Reset the ContextVars bound by ``enter_request``."""
    REQUEST_ID.reset(tokens[0])
    STARTED_AT.reset(tokens[1])


def configure_logger() -> logging.Logger:
    """Attach the PIN filter and millisecond formatter once."""
    logger = logging.getLogger(LOGGER_NAME)
    logger.addFilter(PinRedactFilter())
    handler = logging.StreamHandler()
    handler.setFormatter(MsFormatter())
    logger.addHandler(handler)
    return logger


def _redact_pin_arg(value: object) -> object:
    if isinstance(value, str) and PIN_RE.match(value):
        return PIN_RE.sub("****", value)
    return value
