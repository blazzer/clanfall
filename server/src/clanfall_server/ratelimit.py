"""Sliding-window PIN attempt limiter."""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable
from types import TracebackType


class SlidingWindow:
    """Allow at most ``limit`` hits per key in any ``window`` seconds."""

    def __init__(
        self,
        limit: int,
        window: float,
        clock: Callable[[], float] = time.monotonic,
        *,
        locked: bool = True,
        before_append: Callable[[], None] | None = None,
    ) -> None:
        if limit < 1:
            raise ValueError("limit must be at least 1")
        if window <= 0:
            raise ValueError("window must be positive")
        self.limit = limit
        self.window = window
        self.clock = clock
        self.locked = locked
        self.before_append = before_append
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def __enter__(self) -> None:
        if self.locked:
            self._lock.acquire()

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_value: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        if self.locked:
            self._lock.release()

    def allow(self, key: str) -> bool:
        """Record a hit and return True when ``key`` is still under the limit."""
        with self:
            return self._allow_unlocked(key)

    def count(self, key: str) -> int:
        """Return the number of hits still inside the window."""
        with self:
            return len(self._hits[key])

    def _allow_unlocked(self, key: str) -> bool:
        now = self.clock()
        self._expire(key, now)
        if len(self._hits[key]) >= self.limit:
            return False
        # Pause between the limit check and the append. Callers cannot
        # open that gap themselves; check and append both live in allow().
        if self.before_append is not None:
            self.before_append()
        self._hits[key].append(now)
        return True

    def _expire(self, key: str, now: float) -> None:
        cutoff = now - self.window
        hits = self._hits[key]
        while hits and hits[0] <= cutoff:
            hits.popleft()


class PinAttemptLimiter:
    """Per-IP and per-name PIN attempt limits."""

    def __init__(self, ip: SlidingWindow, name: SlidingWindow) -> None:
        self.ip = ip
        self.name = name

    def allow(self, ip: str, name: str) -> bool:
        """Return True when both the IP and the name still have budget."""
        return self.ip.allow(ip) and self.name.allow(name)
