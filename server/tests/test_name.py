"""Name descriptor: 3–6 ASCII letters, stored upper-cased."""

import pytest

from clanfall_server import Name, normalize_name


def _holder() -> type:
    class Holder:
        name = Name()

        def __init__(self, name: object) -> None:
            self.name = name

    return Holder


def test_class_access_returns_the_descriptor() -> None:
    holder_type = _holder()
    assert isinstance(holder_type.name, Name)
    assert holder_type.name.public_name == "name"
    assert holder_type.name.private_name == "_name"


def test_set_stores_upper_case_on_the_private_attribute() -> None:
    holder_type = _holder()
    holder = holder_type("ada")
    assert holder.name == "ADA"
    assert holder._name == "ADA"


@pytest.mark.parametrize("raw", ["abc", "AbCd", "ABCDEF"])
def test_accepts_three_to_six_letters(raw: str) -> None:
    assert normalize_name(raw) == raw.upper()
    assert _holder()(raw).name == raw.upper()


@pytest.mark.parametrize("raw", ["ab", "abcdefg", "ab1", "ab c", "", "   ", "Été"])
def test_rejects_bad_shape(raw: str) -> None:
    with pytest.raises(ValueError):
        normalize_name(raw)


def test_rejects_non_strings() -> None:
    with pytest.raises(TypeError):
        normalize_name(123)
    with pytest.raises(TypeError):
        _holder()(None)
