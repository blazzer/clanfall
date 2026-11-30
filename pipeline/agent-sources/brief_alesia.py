import json, sys
G="battle-of-gergovia#"; A="battle-of-alesia#"; V="vercingetorix#"
def c(p,q): return {"passage":p,"quote":q}
b={
 "topic":"caesar-1-alesia","when":"52 BC","where":"Central Gaul: Gergovia, the Vingeanne, and Alesia (Mont Auxois)",
 "playerSide":"Gallic coalition (Vercingetorix)",
 "actors":[
  {"id":"a1","name":"Vercingetorix","role":"Arvernian king, supreme commander of the Gallic coalition","goal":"drive the Romans out of Gaul",
   "cite":c(V+"3","Vercingetorix was elected to command a major coalition of tribes"),"fate":{"inWindow":True,"outcome":"surrendered at Alesia; later execution is outside the window","cite":c(V+"3","he was eventually forced to surrender at the Battle of Alesia")}},
  {"id":"a2","name":"Julius Caesar","role":"Roman proconsul and general","goal":"crush the revolt and keep Gaul",
   "cite":c(A+"16","Caesar opted simply to besiege the settlement and starve out the defenders"),"fate":{"inWindow":True,"outcome":"won at Alesia","cite":c(A+"33","For Caesar, Alesia was an enormous personal success")}},
  {"id":"a3","name":"Vercassivellaunus","role":"Vercingetorix's cousin, a commander of the relief army","goal":"break the Roman lines from outside",
   "cite":c(A+"27","appointed Vercassivellaunus, a near relative of Vercingetorix, to lead the attack"),"fate":{"inWindow":True,"outcome":"captured","cite":c(V+"24","Vercassivellaunus was captured")}},
  {"id":"a4","name":"Commius","role":"Atrebatesan chief, a commander of the relief army","goal":"relieve Alesia",
   "cite":c(V+"24","including Vercingetorix's cousin Vercassivellaunus and the Atrebatesan chief Commius"),"fate":{"inWindow":True,"outcome":"relief army broke up","cite":c(A+"30","The relieving army melted away.")}},
  {"id":"a5","name":"The Aedui (Convictolitavis)","role":"powerful tribe, Rome's ally until after Gergovia","goal":"lead Gaul themselves",
   "cite":c(V+"20","Although the Aedui tried to claim leadership"),"fate":{"inWindow":True,"outcome":"spared by Caesar after the surrender, to win them over","cite":c(A+"30","apart from the Aedui and Arverni, whom he hoped to win over")}},
  {"id":"a6","name":"Titus Labienus","role":"Caesar's senior officer","goal":"hold the Roman lines",
   "cite":c(A+"28","Labienus was on the verge of collapse"),"fate":{"inWindow":True,"outcome":"survived","cite":c(A+"28","Caesar then marched to the assistance of Labienus")}},
 ],
 "companions":[
  {"actorId":"a3","relationToLeader":"cousin","diedInWindow":False,"turnedInWindow":False,"personality":"Bold and trusted; chosen to lead the biggest attack.",
   "cite":c(A+"27","appointed Vercassivellaunus, a near relative of Vercingetorix, to lead the attack")},
  {"actorId":"a5","relationToLeader":"new ally, proud rival for leadership","diedInWindow":False,"turnedInWindow":False,"personality":"Proud, powerful, wants his people to lead.",
   "cite":c(V+"20","Although the Aedui tried to claim leadership"),
   "couldHaveTurned":{"plausible":True,"because":"the Aedui had been Rome's allies and changed sides once already","cite":c(V+"20","The defeat precipitated the Aeduan defection")}},
  {"actorId":"a4","relationToLeader":"allied chief who rode out to raise the relief army","diedInWindow":False,"turnedInWindow":False,"personality":"Persuasive; can rally many tribes.",
   "cite":c(V+"24","Command was shared among several leaders")},
 ],
 "timeline":[
  {"date":"spring 52 BC","event":"Caesar is beaten at Gergovia.","cite":c(G+"1","The Gallic cavalry counterattacked the confused Romans and sent them to flight")},
  {"date":"summer 52 BC","event":"The Aedui join the revolt; a council at Bibracte confirms Vercingetorix as leader.","cite":c(V+"20","An assembly was convened at their chief town, Bibracte")},
  {"date":"summer 52 BC","event":"The Gauls drop the starve-them plan and fight a big cavalry battle; Caesar's Germanic horsemen win it.","cite":c(V+"22","the Gauls abandoned Vercingetorix's previous strategy of avoiding pitched battle")},
  {"date":"summer 52 BC","event":"Vercingetorix withdraws to Alesia and sends his cavalry out to call for a relief army.","cite":c(A+"19","Vercingetorix sent out all his cavalry to rally the tribes")},
  {"date":"Sep 52 BC","event":"Caesar builds an inner ring of walls and then an outer ring facing the relief army.","cite":c(A+"24","Caesar constructed an outer fortification (a circumvallation)")},
  {"date":"Sep 52 BC","event":"Vercingetorix collects and rations all the grain.","cite":c(A+"25","Vercingetorix ordered all the grain to be brought to him and rationed it.")},
  {"date":"Sep 52 BC","event":"Relief army attacks the outer wall while the town attacks the inner wall; it fails; a night attack fails.","cite":c(A+"26","However, this combined attack was unsuccessful.")},
  {"date":"Sep 52 BC","event":"Final attack at a weak spot led by Vercassivellaunus; Caesar's cavalry hits the Gauls from behind.","cite":c(A+"28","The Roman cavalry was suddenly seen at the rear of the Gauls")},
  {"date":"Sep 52 BC","event":"The relief army breaks up; Vercingetorix surrenders.","cite":c(A+"30","Vercingetorix was surrendered")},
 ],
 "decisions":[
  {"id":"d1","decider":"a1","situation":"After Gergovia the Aedui join and want to lead.",
   "optionsOnTheTable":[{"option":"Win the vote to lead the whole coalition","cite":c(V+"20","Vercingetorix secured the support of all tribes present")},
                        {"option":"Let the Aedui lead","cite":c(V+"20","Although the Aedui tried to claim leadership")}],
   "chosen":"Win the vote","why":"keep one strategy for all","cite":c(V+"20","by majority decision, was formally recognised")},
  {"id":"d2","decider":"a1","situation":"Caesar joins Labienus; the Gauls must choose battle or the old starve-them plan.",
   "optionsOnTheTable":[{"option":"Big cavalry battle","cite":c(V+"22","led a large cavalry engagement against Caesar")},
                        {"option":"Keep avoiding battle and burn supplies","cite":c(V+"16","he decided to avoid open battles and instead adopted a scorched-earth strategy")}],
   "chosen":"Big cavalry battle (Aedui-led)","why":"confidence after Gergovia","couldntKnow":"how strong Caesar's Germanic horsemen were",
   "cite":c(V+"22","Caesar's Germanic recruits managed to break the Gallic line")},
  {"id":"d3","decider":"a1","situation":"Shut in at Alesia while the ring of walls goes up.",
   "optionsOnTheTable":[{"option":"Send the cavalry out to raise a relief army","cite":c(A+"19","under cover of night, Vercingetorix sent out all his cavalry")},
                        {"option":"Use Alesia as a trap for a pincer attack","cite":c(A+"16","he intended to use Alesia as a trap to conduct a pincer attack")}],
   "chosen":"Send cavalry out","why":"a pincer from inside and outside","couldntKnow":"how strong the Roman works would be",
   "cite":c(A+"16","Vercingetorix likely did not expect the intensity of the Roman siege preparations")},
  {"id":"d4","decider":"a1","situation":"Food is running out.",
   "optionsOnTheTable":[{"option":"Collect and ration all grain","cite":c(A+"25","Vercingetorix ordered all the grain to be brought to him and rationed it.")},
                        {"option":"Break out","cite":c(V+"23","food shortages forced the Gauls to debate surrender or breakout")}],
   "chosen":"Ration","why":"hold until relief came","cite":c(A+"25","The food supply of the population of Alesia")},
  {"id":"d5","decider":"a1","situation":"Relief army attacks; the inner army must break out to meet it.",
   "optionsOnTheTable":[{"option":"Attack the inner wall at once","cite":c(A+"26","The besieged Gauls simultaneously attacked the inner Roman fortification.")},
                        {"option":"Fill the trenches first","cite":c(A+"26","delayed by having to fill trenches dug by the Romans")}],
   "chosen":"Attack, delayed by the trenches","why":"","cite":c(A+"26","led by Vercingetorix, was delayed by having to fill trenches")},
  {"id":"d6","decider":"a1","situation":"The relief army has gone. The council meets.",
   "optionsOnTheTable":[{"option":"Surrender himself","cite":c(A+"30","proposed that he should be killed or surrendered alive to appease the Romans")},
                        {"option":"Escape","cite":c(V+"29","Now Vercingetorix might have escaped")}],
   "chosen":"Surrendered himself","why":"to spare his people; perhaps hoping for mercy","cite":c(V+"28","Vercingetorix surrendered hoping for clemency")},
 ],
 "outcome":"The relief army broke up and Vercingetorix surrendered; organised Gallic resistance ended.",
 "plausibleCounterfactuals":["SPECULATION: keeping the starve-them strategy instead of the cavalry battle might have kept the army out of Alesia.","SPECULATION: better-timed attacks from inside and outside might have broken the weak spot."],
 "sideOptions":[{"actor":"a1","why":"recommended: a defender uniting rival tribes","concerns":"he loses; the ending must be dignified","policyStatus":"allowed"},
                {"actor":"a2","why":"famous engineering","concerns":"Caesar is the invader; omitted atrocities would dominate","policyStatus":"allowed"}],
 "contentFlags":[],
 "filters":["The expelled non-combatants left between the walls are omitted entirely.","Captives given as slaves are omitted.","Vercingetorix's execution in 46 BC is outside the window and never mentioned.","The Avaricum massacre is before the window and not mentioned.","Critognatus's speech is omitted.","Trap details stay non-graphic: 'sharp stakes and hidden pits'."]
}
g=json.load(open('/workspace/clanfall/pipeline-wt/pipeline/grounding/caesar-1-alesia/passages.json'))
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
