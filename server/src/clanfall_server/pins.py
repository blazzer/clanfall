"""Optional profile PINs, hashed with hashlib.scrypt."""

from __future__ import annotations

import hashlib
import hmac
import secrets

from clanfall_server.naming import normalize_name

PIN_N = 2**14
PIN_R = 8
PIN_P = 1
PIN_DKLEN = 32
PIN_SALT_LEN = 16


def normalize_pin(value: object) -> str:
    """Return a 4-digit PIN, or raise."""
    if not isinstance(value, str):
        raise TypeError("PIN must be a string")
    if len(value) != 4 or not value.isdigit():
        raise ValueError("PIN must be 4 digits")
    return value


def hash_pin(pin: str) -> str:
    """Return ``salt$digest`` for ``pin`` using scrypt."""
    salt = secrets.token_bytes(PIN_SALT_LEN)
    digest = hashlib.scrypt(
        normalize_pin(pin).encode("utf-8"),
        salt=salt,
        n=PIN_N,
        r=PIN_R,
        p=PIN_P,
        dklen=PIN_DKLEN,
    )
    return f"{salt.hex()}${digest.hex()}"


def check_pin(pin: str, stored: str) -> bool:
    """Return True when ``pin`` matches the stored scrypt record."""
    try:
        salt_hex, digest_hex = stored.split("$", 1)
        actual = hashlib.scrypt(
            normalize_pin(pin).encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=PIN_N,
            r=PIN_R,
            p=PIN_P,
            dklen=PIN_DKLEN,
        )
        return hmac.compare_digest(actual, bytes.fromhex(digest_hex))
    except (TypeError, ValueError):
        return False


class MemoryPinBook:
    """In-memory PIN hashes, keyed by normalized profile name."""

    def __init__(self) -> None:
        self._hashes: dict[str, str] = {}

    def get(self, name: str) -> str | None:
        return self._hashes.get(normalize_name(name))

    def set(self, name: str, pin: str) -> None:
        self._hashes[normalize_name(name)] = hash_pin(pin)

    def clear(self, name: str) -> None:
        self._hashes.pop(normalize_name(name), None)

    def matches(self, name: str, pin: str) -> bool:
        stored = self.get(name)
        if stored is None:
            return False
        return check_pin(pin, stored)
