"""t-string SQL helper."""

import pytest

from clanfall_server.sql import sql


def test_sql_replaces_interpolations_with_placeholders() -> None:
    name = "ADA"
    query, params = sql(t"SELECT name FROM profiles WHERE name = {name}")
    assert query == "SELECT name FROM profiles WHERE name = ?"
    assert params == ("ADA",)


def test_sql_keeps_a_quote_out_of_the_statement() -> None:
    name = "O'Brien"
    query, params = sql(t"SELECT name FROM profiles WHERE name = {name}")
    assert "O'Brien" not in query
    assert "?" in query
    assert params == ("O'Brien",)


def test_sql_rejects_a_plain_string() -> None:
    with pytest.raises(TypeError):
        sql("SELECT 1")  # type: ignore[arg-type]
