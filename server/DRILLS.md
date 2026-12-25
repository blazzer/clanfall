# CF2 drills

The SQLite store, schema, and tests are already in place. Four functions are stubbed. Each drill is done when its tests pass. Tab completion off. Do not edit the tests.

Run from `D:\!work\2026\clanfall\server`:

```
.venv\Scripts\python -m pytest tests/test_sqlitestore.py::test_connection_closes_after_the_context
.venv\Scripts\python -m pytest tests/test_sqltypes.py::test_faction_and_trait_adapters_round_trip
.venv\Scripts\python -m pytest tests/test_sqltypes.py::test_aware_datetime_is_stored_as_utc_iso tests/test_sqltypes.py::test_naive_datetime_is_rejected
.venv\Scripts\python -m pytest tests/test_sql.py tests/test_sqltypes.py::test_trait_combination_survives_save_and_load tests/test_sqlitestore.py tests/test_store.py -k sqlite
.venv\Scripts\python -m pytest
.venv\Scripts\python -m mypy --strict src
```

## Drill 1 — connection lifetime (Day 4)

File: `src/clanfall_server/connection.py`

Implement `open_connection`. It is a `@contextmanager`. Open the SQLite file, yield the connection, and close the connection when the `with` block ends, including when the body raises.

`tests/test_sqlitestore.py::test_connection_closes_after_the_context` fails until a closed connection refuses another statement.

## Drill 2 — Enum and Flag persistence (Day 6)

File: `src/clanfall_server/sqltypes.py`

Implement `adapt_faction`, `convert_faction`, `adapt_trait`, `convert_trait`, and `register_types`.

- `Faction` is a `StrEnum`. Store `faction.value`.
- `Trait` is a `Flag`. Store `trait.value`, an `int`. `int(trait)` raises `TypeError`.
- Register adapters for the Python types and converters for the declared column types `FACTION` and `TRAIT`.
- `register_types` must be safe to call more than once.

`test_faction_and_trait_adapters_round_trip` writes `Faction` and `Trait` values through sqlite3 and reads them back. That test does not use `SqliteStore`.

Leave the datetime functions for drill 3. `register_types` should still register them once those functions exist; for this drill you may register only Faction and Trait, then add datetime in drill 3.

The store round-trip `test_trait_combination_survives_save_and_load` waits until drill 4, because `SqliteStore` builds its statements with `sql()`.

## Drill 3 — timezone-aware datetime

File: `src/clanfall_server/sqltypes.py`

Implement `adapt_datetime` and `convert_datetime`, and register them for `datetime` and the declared type `TIMESTAMP`.

- A naive datetime raises `ValueError`.
- An aware datetime is stored as UTC ISO-8601 text.
- Loading returns an aware UTC datetime for the same instant.

`test_aware_datetime_is_stored_as_utc_iso` uses `ZoneInfo("America/Edmonton")`.

## Drill 4 — t-string SQL

File: `src/clanfall_server/sql.py`

Implement `sql(template)`. Walk the t-string. Copy literal text through. Replace each interpolation with `?` and collect the values, in order.

`test_sql_keeps_a_quote_out_of_the_statement` passes a name containing `'`. The quote must appear in the parameter tuple, not in the SQL text.

`SqliteStore` already calls `sql()`, so these stay red until this helper works:

- `test_trait_combination_survives_save_and_load` — `Trait.LOYAL | Trait.BRAVE` comes back unchanged
- `test_quoted_setting_is_stored_safely`
- the shared `test_store.py` cases for the `sqlite` parameter
