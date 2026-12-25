"""SQLite connection lifetime."""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from clanfall_server.sqltypes import register_types

register_types()

@contextmanager
def open_connection(path: Path) -> Iterator[sqlite3.Connection]:
    """Open ``path``, yield the connection, and close it afterwards."""
    conn = None
    try:
        conn = sqlite3.connect(path)
        conn.row_factory = sqlite3.Row
        yield conn
    finally:
        if conn is not None:
            conn.close()
