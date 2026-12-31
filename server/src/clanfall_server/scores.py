"""In-memory scores and top-N ranking."""

from __future__ import annotations

import heapq

from clanfall_server.naming import normalize_name


class ScoreBook:
    """Latest score per profile name."""

    def __init__(self) -> None:
        self._scores: dict[str, int] = {}

    def set(self, name: str, score: int) -> None:
        self._scores[normalize_name(name)] = score

    def top(self, n: int) -> list[dict[str, object]]:
        """Return the ``n`` highest scores using a max-heap."""
        if n < 1:
            return []
        heap: list[tuple[int, str]] = []
        for name, score in self._scores.items():
            heapq.heappush_max(heap, (score, name))
        ranked: list[dict[str, object]] = []
        for _ in range(min(n, len(heap))):
            score, name = heapq.heappop_max(heap)
            ranked.append({"name": name, "score": score})
        return ranked
