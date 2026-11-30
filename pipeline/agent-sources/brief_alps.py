import json, sys
H="hannibal-s-crossing-of-the-alps#"
def c(p,q): return {"passage":H+str(p),"quote":q}
b={
 "topic":"alps-crossing","when":"218 BC","where":"From Iberia across the Rhône and the Alps into the Po Valley",
 "playerSide":"Carthage (Hannibal)",
 "actors":[
  {"id":"a1","name":"Hannibal","role":"Carthaginian commander","goal":"take the war to Italy over the Alps",
   "cite":c(2,"Hannibal led his Carthaginian army over the Alps and into Italy"),"fate":{"inWindow":True,"outcome":"reached Italy with fewer than half his army","cite":c(86,"arriving in Italy with fewer than 35,000")}},
  {"id":"a2","name":"Hanno","role":"officer who led the flank crossing","goal":"cross upriver and surprise the Cavares",
   "cite":c(47,"It was here that Hanno decided to cross"),"fate":{"inWindow":True,"outcome":"survived; his attack worked","cite":c(52,"charged down on the rear and flanks of the Cavares")}},
  {"id":"a3","name":"Magilus","role":"Gallic chief from the Po Valley","goal":"bring Hannibal to Italy as an ally",
   "cite":c(60,"Hannibal introduced his army to Magilus and other Gallic chiefs"),"fate":{"inWindow":True,"outcome":"survived","cite":c(60,"The troops' enthusiasm was said to have been uplifted")}},
  {"id":"a4","name":"Brancus","role":"elder claimant in a chiefdom at the Insula","goal":"win his civil war",
   "cite":c(64,"Hannibal chose the cause of the elder of the two combatants, Brancus."),"fate":{"inWindow":True,"outcome":"won with Hannibal's help","cite":c(64,"he formed an alliance with Brancus")}},
  {"id":"a5","name":"The Centrones","role":"mountain tribe","goal":"rob the column in a narrow pass",
   "cite":c(76,"they encountered the Centrones, who brought gifts and cattle"),"fate":{"inWindow":True,"outcome":"their ambush failed","cite":c(79,"By morning, the Centrones were no longer in the area.")}},
  {"id":"a6","name":"Publius Scipio","role":"Roman consul","goal":"stop Hannibal",
   "cite":c(58,"the consul decided to return to Italy and await the arrival of Hannibal"),"fate":{"inWindow":True,"outcome":"missed Hannibal at the Rhône","cite":c(58,"await the arrival of Hannibal as he descended from the Alps")}},
 ],
 "companions":[
  {"actorId":"a2","relationToLeader":"trusted officer","diedInWindow":False,"turnedInWindow":False,"personality":"Quick and quiet; builds rafts overnight.",
   "cite":c(47,"lashing the logs together with reliable ropes")},
  {"actorId":"a3","relationToLeader":"Gallic ally and guide","diedInWindow":False,"turnedInWindow":False,"personality":"A persuasive chief who speaks for the far side.",
   "cite":c(60,"Magilus spoke of the support that the recently conquered Padane Gauls")},
 ],
 "timeline":[
  {"date":"218 BC","event":"Hannibal crosses the Rhône; Hanno's flank attack routs the Cavares.","cite":c(52,"Hanno's corps revealed themselves")},
  {"date":"218 BC","event":"At the Insula he backs Brancus and gets supplies and protection.","cite":c(64,"he received supplies that were required")},
  {"date":"218 BC","event":"He tricks the Allobroges with camp-fires and takes the pass at night.","cite":c(70,"he ordered that as many camp-fires be lit as possible")},
  {"date":"218 BC","event":"The Centrones bring gifts, then ambush; the rearguard holds.","cite":c(78,"Hannibal's heavily armed rearguard held back from entering the pass")},
  {"date":"end of October 218 BC","event":"Snow and losses sap morale; Hannibal points toward Italy.","cite":c(80,"It was the end of October and snowy weather")},
  {"date":"218 BC","event":"A landslide blocks the descent; the army fixes the path.","cite":c(84,"Both the sick and the healthy were put to this task.")},
 ],
 "decisions":[
  {"id":"d1","decider":"a1","situation":"The Cavares wait on the far bank of the Rhône.",
   "optionsOnTheTable":[{"option":"Send Hanno upriver to cross and attack from behind","cite":c(47,"Hanno was ordered up the bank and guided by native Gauls")},
                        {"option":"Cross straight at them","cite":c(45,"awaiting Hannibal's army to cross")}],
   "chosen":"Flank crossing, then main crossing","why":"leave little to chance","cite":c(55,"as little as possible was left to chance")},
  {"id":"d2","decider":"a1","situation":"Two brothers fight for the chiefdom on his road.",
   "optionsOnTheTable":[{"option":"Back the elder brother, Brancus","cite":c(64,"Hannibal chose the cause of the elder")},
                        {"option":"Back the younger","cite":c(64,"the younger and less popularly supported one")}],
   "chosen":"Back Brancus","why":"supplies and safe passage","cite":c(64,"he received Brancus' diplomatic protection")},
  {"id":"d3","decider":"a1","situation":"The Allobroges hold the pass by day.",
   "optionsOnTheTable":[{"option":"Trick them with camp-fires and take the pass at night","cite":c(70,"left their fortified position at night")},
                        {"option":"Attack the fortified pass","cite":c(70,"the passes had been fortified by the Allobroges")}],
   "chosen":"Night trick","why":"they left at night","cite":c(71,"seized control of the pass")},
  {"id":"d4","decider":"a1","situation":"The Centrones offer gifts and guides.",
   "optionsOnTheTable":[{"option":"Accept but march ready for a trick","cite":c(78,"having anticipated deceit by the Centrones")},
                        {"option":"Trust them fully","cite":c(76,"the Centrones guided his army for two days")}],
   "chosen":"Accept, suspicious","why":"he suspected deceit","cite":c(76,"Hannibal was concerned and suspicious of the Centrones")},
  {"id":"d5","decider":"a1","situation":"A landslide blocks the way down.",
   "optionsOnTheTable":[{"option":"Detour through deep snow","cite":c(83,"Hannibal attempted to detour")},
                        {"option":"Fix the path","cite":c(84,"Hannibal ordered his men to set about fixing the mule path")}],
   "chosen":"Fix the path after the detour failed","why":"the detour was impossible","cite":c(83,"this route was impossible for an army to traverse")},
 ],
 "outcome":"Hannibal crossed the Alps and reached Italy with fewer than half of the men he started with, then rested his army near the plains.",
 "plausibleCounterfactuals":["SPECULATION: making real friends of the tribes on the way could have saved many lives.","SPECULATION: striking at once, without rest, would have thrown away the surprise."],
 "sideOptions":[{"actor":"a1","why":"recommended: suggested side; a bold march kids can follow","concerns":"his later war is outside this episode","policyStatus":"allowed"},
                {"actor":"a6","why":"","concerns":"defender","policyStatus":"allowed"}],
 "contentFlags":[],
 "filters":["Cannae and the later war are left out; the episode ends when the army reaches Italy.","Deaths in the snow are told as 'many cats did not make it'.","Siege of Saguntum and the sale of its people are omitted."]
}
g=json.load(open('/workspace/clanfall/pipeline-wt/pipeline/grounding/alps-crossing/passages.json'))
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
