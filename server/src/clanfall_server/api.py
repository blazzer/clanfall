"""Flask app factory for the optional profile API."""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import TypedDict

from flask import Flask, Response, request
from flask.typing import ResponseReturnValue

from clanfall_server.factions import Faction, Trait
from clanfall_server.jsoncodec import ClanfallJSONEncoder, decode_flag, decode_strenum
from clanfall_server.pins import MemoryPinBook, normalize_pin
from clanfall_server.profile import Profile
from clanfall_server.repository import ConflictError, ProfileStore

ALLOWED_PUT_KEYS = frozenset({"faction", "traits", "settings", "friend", "pin"})


class PutBody(TypedDict):
    faction: Faction
    traits: Trait
    settings: dict[str, str]
    friend: Profile | None
    pin: str | None


def create_app(
    store: ProfileStore, pins: MemoryPinBook | None = None
) -> Flask:
    """Build a Flask app that reads and writes ``store``."""
    app = Flask(__name__)
    pinbook = pins if pins is not None else MemoryPinBook()

    def error(status: int, message: str) -> tuple[Response, int]:
        return _json_response({"error": message}, status), status

    def require_pin(
        name: str, offered: str | None = None, create: bool = False
    ) -> tuple[Response, int] | None:
        try:
            stored = pinbook.get(name)
        except (TypeError, ValueError) as exc:
            return error(400, str(exc))
        if offered is None:
            offered = request.headers.get("X-Pin")
        if stored is not None and (
            offered is None or not pinbook.matches(name, offered)
        ):
            return error(401, "pin required")
        if offered is not None and create:
            try:
                pinbook.set(name, normalize_pin(offered))
            except (TypeError, ValueError):
                return error(401, "invalid pin")
        return None

    @app.get("/profiles/<name>")
    def get_profile(name: str) -> ResponseReturnValue:
        pin_required = require_pin(name)
        if pin_required is not None:
            return pin_required
        try:
            stored = store.get(name)
        except KeyError:
            return error(404, "profile not found")
        except ValueError:
            return error(400, "invalid name")
        if stored is None:
            return error(404, "profile not found")
        return _json_response(stored.to_record(), 200)

    @app.put("/profiles/<name>")
    def put_profile(name: str) -> ResponseReturnValue:
        body = _read_put_body()
        if isinstance(body, tuple):
            return body[0]
        new_pin = body["pin"]
        pin_required = require_pin(name, new_pin, create=True)
        if pin_required is not None:
            return pin_required
        try:
            stored = store.get(name)
        except ValueError:
            return error(400, "invalid name")
        except KeyError:
            stored = None
        profile = Profile(
            name=name,
            faction=body["faction"],
            traits=body["traits"],
            settings=body["settings"],
            friend=body["friend"],
        )
        if stored is None:
            try:
                store.add(profile)
            except ConflictError:
                return error(409, "profile already exists")
            status = 201
        else:
            store.upsert(profile)
            status = 200
        return _json_response(profile.to_record(), status)

    @app.delete("/profiles/<name>")
    def delete_profile(name: str) -> ResponseReturnValue:
        pin_required = require_pin(name)
        if pin_required is not None:
            return pin_required
        try:
            store.get(name)
        except ValueError:
            return error(400, "invalid name")
        except KeyError:
            return error(404, "profile not found")
        pinbook.clear(name)
        store.remove(name)
        return Response(status=204)

    return app


def _json_response(payload: object, status: int) -> Response:
    body = json.dumps(payload, cls=ClanfallJSONEncoder, sort_keys=True)
    return Response(body, status=status, mimetype="application/json")


def _read_put_body() -> PutBody | tuple[Response, int]:
    raw = request.get_json(silent=True)
    if not isinstance(raw, dict):
        return _json_response({"error": "invalid json"}, 400), 400
    extra = set(raw) - ALLOWED_PUT_KEYS
    if extra:
        return _json_response({"error": "invalid json"}, 400), 400
    if "faction" not in raw:
        return _json_response({"error": "invalid json"}, 400), 400
    try:
        faction = decode_strenum(Faction, raw["faction"])
        traits_raw = raw.get("traits", 0)
        traits = Trait(0) if traits_raw in (None, 0) else decode_flag(Trait, traits_raw)
        settings = _settings(raw.get("settings", {}))
        friend = _friend(raw.get("friend"))
        pin = None if "pin" not in raw else normalize_pin(raw["pin"])
    except (TypeError, ValueError, KeyError):
        return _json_response({"error": "invalid json"}, 400), 400
    return {
        "faction": faction,
        "traits": traits,
        "settings": settings,
        "friend": friend,
        "pin": pin,
    }


def _settings(raw: object) -> dict[str, str]:
    if not isinstance(raw, Mapping):
        raise TypeError("settings must be an object")
    settings: dict[str, str] = {}
    for key, value in raw.items():
        if not isinstance(key, str) or not isinstance(value, str):
            raise TypeError("settings must map strings to strings")
        settings[key] = value
    return settings


def _friend(raw: object) -> Profile | None:
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise TypeError("friend must be a name")
    return Profile(raw)
