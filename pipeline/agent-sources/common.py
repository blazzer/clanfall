import json
def reads(ep):
    r=set()
    def w(c):
        if isinstance(c,dict):
            for k in ("flag","notFlag"):
                if k in c: r.add(c[k])
            for k in ("all","any"):
                for x in c.get(k,[]): w(x)
        elif isinstance(c,list):
            for x in c: w(x)
    for card in ep["beats"]+ep["pool"]: w(card.get("conditions",[]))
    for e in ep["endings"]: w(e.get("conditions",[]))
    for c in ep.get("companions",[]): w(c.get("turnsWhen",{}))
    for a in ep.get("attacks",[]): w(a.get("unless",{}))
    return r
def strip_unread(ep):
    r=reads(ep)
    for card in ep["beats"]+ep["pool"]:
        for ch in card["choices"]:
            e=ch["effects"]
            if "setFlags" in e:
                e["setFlags"]=[f for f in e["setFlags"] if f in r]
                if not e["setFlags"]: del e["setFlags"]
    return ep
