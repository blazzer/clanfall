"""PIN hashing with hashlib.scrypt."""

import pytest

from clanfall_server.pins import MemoryPinBook, check_pin, hash_pin, normalize_pin


def test_normalize_pin_accepts_four_digits() -> None:
    assert normalize_pin("0421") == "0421"
    with pytest.raises(ValueError):
        normalize_pin("421")
    with pytest.raises(ValueError):
        normalize_pin("abcd")
    with pytest.raises(TypeError):
        normalize_pin(1234)


def test_hash_pin_is_salted_and_check_pin_matches() -> None:
    first = hash_pin("1234")
    second = hash_pin("1234")
    assert first != second
    assert "1234" not in first
    assert check_pin("1234", first) is True
    assert check_pin("9999", first) is False


def test_memory_pin_book_stores_hash_not_pin() -> None:
    book = MemoryPinBook()
    assert book.get("ADA") is None
    book.set("ada", "1234")
    stored = book.get("ADA")
    assert stored is not None
    assert stored != "1234"
    assert book.matches("ADA", "1234") is True
    assert book.matches("ADA", "0000") is False
    book.clear("ada")
    assert book.get("ADA") is None
