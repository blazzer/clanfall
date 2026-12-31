# Clanfall server — CF4

Optional profile backend. The browser game stays a static site and does not call this process.

CF1 and CF2 store profiles in JSON lines or SQLite. CF3 adds JSON conversion and a Flask API. CF4 adds PIN rate limits, request logging, JSON-lines export/import, and top scores.

Python 3.15. Flask is required. The tests are the contract.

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
| `jsoncodec.py` | `to_jsonable`, JSON encoder, decode helpers |
| `pins.py` | scrypt PIN hash and in-memory PIN book |
| `api.py` | Flask app factory |
| `ratelimit.py` | sliding-window PIN limits |
| `reqlog.py` | request logger, PIN filter, ms formatter, ContextVar |
| `exportio.py` | export generator, import match/case, flatten |
| `scores.py` | top scores |
