import json, sys
S="spanish-armada#"
def c(p,q): return {"passage":p,"quote":q}
b={
 "topic":"great-flotilla","when":"1587 to 1588","where":"The English Channel, from Plymouth to Calais and Gravelines",
 "playerSide":"England (Elizabeth I)",
 "actors":[
  {"id":"a1","name":"Elizabeth I","role":"Queen of England","goal":"stop the invasion",
   "cite":c(S+"55","Elizabeth went to Tilbury on 18 August to review her forces"),"fate":{"inWindow":True,"outcome":"England was not invaded","cite":c(S+"70","the Spanish Armada had failed to invade England")}},
  {"id":"a2","name":"Francis Drake","role":"privateer and vice admiral","goal":"strike Spain first, and win prizes",
   "cite":c(S+"20","A raid on Cádiz, led by privateer Francis Drake in April 1587"),"fate":{"inWindow":True,"outcome":"survived","cite":c(S+"43","Drake, who was a substantial shipowner, offered one of his own ships")}},
  {"id":"a3","name":"Lord Howard of Effingham","role":"commander of the English fleet","goal":"keep the fleets from joining Parma",
   "cite":c(S+"59","Howard called a halt to the pursuit"),"fate":{"inWindow":True,"outcome":"helped his sick sailors from his own purse","cite":c(S+"72","Howard set an example by doing what he could out of his own purse")}},
  {"id":"a4","name":"Francis Walsingham","role":"spymaster","goal":"warn early, prepare fireships",
   "cite":c(S+"20","Elizabeth's security chief and spymaster, Sir Francis Walsingham"),"fate":{"inWindow":True,"outcome":"survived","cite":c(S+"43","Walsingham had already sent orders to Dover")}},
  {"id":"a5","name":"Duke of Medina Sidonia","role":"commander of the armada","goal":"join Parma's army",
   "cite":c(S+"22","He was replaced by the Duke of Medina Sidonia."),"fate":{"inWindow":True,"outcome":"led the survivors home","cite":c(S+"3","the Spanish ships returned home via Scotland and Ireland")}},
  {"id":"a6","name":"Duke of Parma","role":"commander of the invasion army in Flanders","goal":"cross to England in barges",
   "cite":c(S+"38","Parma's army, reduced by disease to 16,000"),"fate":{"inWindow":True,"outcome":"never crossed","cite":c(S+"41","the Army of Flanders escaped the trap")}},
  {"id":"a7","name":"Justinus van Nassau (Dutch fleet)","role":"Dutch admiral","goal":"keep Parma's barges in port",
   "cite":c(S+"39","Dunkirk was blockaded by a Dutch fleet of 30 flyboats"),"fate":{"inWindow":True,"outcome":"kept the blockade","cite":c(S+"41","The Dutch enjoyed an unchallenged naval advantage in these waters")}},
 ],
 "companions":[
  {"actorId":"a2","relationToLeader":"daring captain","diedInWindow":False,"turnedInWindow":False,"personality":"Bold, lucky, loves a prize.",
   "cite":c(S+"34","which he snuffed out to slip away from the Spanish ships"),
   "couldHaveTurned":{"plausible":True,"because":"he left the line at night to take a rich prize","cite":c(S+"34","causing the rest of his fleet to become scattered and disarrayed by dawn")}},
  {"actorId":"a3","relationToLeader":"fleet commander","diedInWindow":False,"turnedInWindow":False,"personality":"Careful, loyal, cares for his sailors.",
   "cite":c(S+"72","Howard set an example by doing what he could out of his own purse")},
  {"actorId":"a4","relationToLeader":"spymaster","diedInWindow":False,"turnedInWindow":False,"personality":"Watchful and well prepared.",
   "cite":c(S+"43","Walsingham had already sent orders to Dover")},
 ],
 "timeline":[
  {"date":"April 1587","event":"Drake raids Cádiz and sets the armada back a year.","cite":c(S+"20","setting preparations back by a year")},
  {"date":"February 1588","event":"Santa Cruz dies; Medina Sidonia, with no naval experience, takes command.","cite":c(S+"22","Medina Sidonia had no naval experience")},
  {"date":"29 July 1588","event":"The armada is sighted; beacons carry the news.","cite":c(S+"29","a system of beacons that had been constructed along the south coast")},
  {"date":"31 July 1588","event":"The English gain the weather gage and fight from a distance.","cite":c(S+"31","thus gaining the weather gage, a significant advantage")},
  {"date":"7 August 1588","event":"The armada anchors off Calais; Parma's army is not ready and the Dutch block it.","cite":c(S+"39","word came too late that Parma's army had yet to be equipped")},
  {"date":"7-8 August 1588","event":"Fireships break the crescent; the Spanish cut their anchors.","cite":c(S+"44","the rest of the fleet cut their anchor cables and scattered")},
  {"date":"8 August 1588","event":"Battle of Gravelines; the English run out of shot.","cite":c(S+"50","the English ships began to run out of ammunition")},
  {"date":"18 August 1588","event":"Elizabeth speaks at Tilbury.","cite":c(S+"55","She gave them her royal address")},
  {"date":"autumn 1588","event":"Storms wreck many armada ships; English sailors are sent home without pay and many die of disease.","cite":c(S+"71","sending them home without pay")},
 ],
 "decisions":[
  {"id":"d1","decider":"a1","situation":"Spain is preparing an invasion.",
   "optionsOnTheTable":[{"option":"Raid the Spanish harbours first","cite":c(S+"20","captured or destroyed about 30 ships")},
                        {"option":"Keep negotiating","cite":c(S+"26","On 6 July, negotiations were abandoned")}],
   "chosen":"Raid, then talk","why":"delay the armada","cite":c(S+"20","setting preparations back by a year")},
  {"id":"d2","decider":"a3","situation":"The armada sails up the Channel in a crescent.",
   "optionsOnTheTable":[{"option":"Keep the weather gage and fight from a distance","cite":c(S+"32","the English kept beyond grappling range")},
                        {"option":"Close in to fight at close range","cite":c(S+"34","Howard formed his ships into a line of battle to attack at close range")}],
   "chosen":"Distance","why":"Spanish strength was boarding","cite":c(S+"32","Given the Spanish advantage in close-quarter fighting")},
  {"id":"d3","decider":"a3","situation":"The armada anchors off Calais waiting for Parma.",
   "optionsOnTheTable":[{"option":"Send fireships","cite":c(S+"43","sacrificed eight of their own warships")},
                        {"option":"Wait for proper fireships","cite":c(S+"43","they could not wait for proper fireships")}],
   "chosen":"Fireships at once","why":"wind and currents were right","cite":c(S+"43","The wind and currents were favourable")},
  {"id":"d4","decider":"a1","situation":"The danger has passed; sailors are sick and unpaid.",
   "optionsOnTheTable":[{"option":"Discharge them without pay","cite":c(S+"71","sending them home without pay")},
                        {"option":"Help them","cite":c(S+"72","the Chatham Chest was set up")}],
   "chosen":"Discharged without pay","why":"costs were huge","couldntKnow":"","cite":c(S+"71","the costs of this defensive effort were mounting")},
 ],
 "outcome":"The armada never joined Parma's army; scattered by fireships and beaten at Gravelines, it sailed home around Scotland and Ireland, where storms wrecked many ships.",
 "plausibleCounterfactuals":["SPECULATION: paying and caring for the sailors could have saved thousands of lives.","SPECULATION: if Parma's barges had got out, England would have had to fight on land."],
 "sideOptions":[{"actor":"a1","why":"recommended: a small country facing a huge invasion","concerns":"the sailors' treatment afterwards","policyStatus":"allowed"},
                {"actor":"a5","why":"","concerns":"invader","policyStatus":"allowed"}],
 "contentFlags":[],
 "filters":["The killing of shipwrecked Spaniards in Ireland is omitted entirely.","Disease is mentioned only as 'sick sailors'.","Religious conflict is described only as 'the two clans had quarrelled for years'."]
}
g=json.load(open('/workspace/clanfall/pipeline-wt/pipeline/grounding/great-flotilla/passages.json'))
ps={p['id']:p['text'] for p in g['passages']}
bad=[]
def walk(o):
    if isinstance(o,dict):
        if set(o)=={"passage","quote"}:
            t=ps.get(o['passage'])
            if t is None or o['quote'] not in t or len(o['quote'].split())>15: bad.append(o)
        for v in o.values(): walk(v)
    elif isinstance(o,list):
        for v in o: walk(v)
walk(b); print("BAD",bad)
json.dump(b,open(sys.argv[1],'w'),indent=1,ensure_ascii=False)
