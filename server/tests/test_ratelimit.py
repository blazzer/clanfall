"""Sliding-window PIN limiter and the unlocked race."""

import threading

from clanfall_server.ratelimit import PinAttemptLimiter, SlidingWindow


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


def test_sliding_window_blocks_after_limit_then_recovers() -> None:
    clock = FakeClock()
    window = SlidingWindow(limit=2, window=10.0, clock=clock)
    assert window.allow("ada") is True
    assert window.allow("ada") is True
    assert window.allow("ada") is False
    clock.now = 10.0
    assert window.allow("ada") is True


def test_ip_and_name_limits_are_independent() -> None:
    clock = FakeClock()
    limiter = PinAttemptLimiter(
        SlidingWindow(limit=2, window=10.0, clock=clock),
        SlidingWindow(limit=2, window=10.0, clock=clock),
    )
    assert limiter.allow("1.1.1.1", "ADA") is True
    assert limiter.allow("1.1.1.1", "ADA") is True
    assert limiter.allow("1.1.1.1", "BOB") is False
    assert limiter.allow("8.8.8.8", "BOB") is True


def test_lock_keeps_concurrent_hits_at_the_limit() -> None:
    window = SlidingWindow(limit=5, window=60.0)
    allowed: list[bool] = []
    lock = threading.Lock()

    def worker() -> None:
        local = [window.allow("shared") for _ in range(20)]
        with lock:
            allowed.extend(local)

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert allowed.count(True) == 5
    assert window.count("shared") == 5


def test_unlocked_window_can_exceed_the_limit() -> None:
    threads = 8
    barrier = threading.Barrier(threads)
    window = SlidingWindow(
        limit=3,
        window=60.0,
        locked=False,
        before_append=barrier.wait,
    )
    allowed: list[bool] = []
    lock = threading.Lock()

    def worker() -> None:
        result = window.allow("shared")
        with lock:
            allowed.append(result)

    workers = [threading.Thread(target=worker) for _ in range(threads)]
    for thread in workers:
        thread.start()
    for thread in workers:
        thread.join()
    assert allowed.count(True) == threads
    assert window.count("shared") == threads
    assert window.count("shared") > window.limit
