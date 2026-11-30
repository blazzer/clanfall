import json, sys
def ch(id, label, plain, meters=None, rel=None, trust=None, flags=None, kill=None, delayed=None, after=None, hist=False, clear=None):
    e = {}
    if meters: e["meters"] = meters
    if rel: e["relations"] = rel
    if trust: e["trust"] = trust
    if flags: e["setFlags"] = flags
    if clear: e["clearFlags"] = clear
    if kill: e["kill"] = kill
    if delayed: e["delayed"] = delayed
    c = {"id": id, "label": label, "effects": e}
    if hist: c["historical"] = True
    if after: c["after"] = after
    if plain: c["plain"] = plain
    return c

