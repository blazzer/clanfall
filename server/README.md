# Clanfall server — CF2

Optional profile backend. The browser game stays a static site and does not call this process.

CF1 is done: profile, factions, repository, and the JSON-lines store. This pass adds SQLite. The store class, schema, and tests are already written. `DRILLS.md` lists the four functions left for hand edits. Do not start Flask here.

Python 3.15. The tests are the contract.

```
.venv\Scripts\python -m pytest
.venv\Scripts\python -m mypy --strict src
.venv\Scripts\python scripts/pre-commit
```

| Module | Owns |
|---|---|
| `naming.py` | `Name` descriptor and `normalize_name` |
| `profile.py` | frozen `Profile`, settings snapshot, annotation cache |
| `factions.py` | `Faction`, `Trait`, `episode_factions` |
| `repository.py` | `Repository`, `ProfileStore`, `MISSING`, `ConflictError` |
| `textstore.py` | `TextStore` |
| `connection.py` | `open_connection` lifetime |
| `sqltypes.py` | sqlite3 adapters for Faction, Trait, datetime |
| `sql.py` | t-string `sql()` helper |
| `sqlitestore.py` | `SqliteStore` |

`tests/conftest.py` parametrizes the store by kind: `"text"` and `"sqlite"`. The tests in `test_store.py` are unchanged from CF1.
