import json, sys
B="berlin-blockade#"
def c(p,q): return {"passage":p,"quote":q}
b={
 "topic":"ridge-airlift","when":"June 1948 to May 1949","where":"Berlin, inside the Soviet zone of occupied Germany",
 "playerSide":"Western Allies / West Berlin",
 "actors":[
  {"id":"a1","name":"Lucius D. Clay","role":"American military governor in Germany","goal":"keep West Berlin supplied without starting a war",
   "cite":c(B+"35","Clay gave the order to launch Operation Vittles"),"fate":{"inWindow":True,"outcome":"honoured when the blockade ended","cite":c(B+"82","was saluted by 11,000 US soldiers")}},
  {"id":"a2","name":"William H. Tunner","role":"airlift commander","goal":"deliver the most tonnage safely",
   "cite":c(B+"47","his precise approach earned him the nickname \"Willie the Whip\""),"fate":{"inWindow":True,"outcome":"ran the airlift to its record","cite":c(B+"72","without a single accident")}},
  {"id":"a3","name":"Gail Halvorsen","role":"airlift pilot","goal":"cheer up Berlin's children",
   "cite":c(B+"77","Lieutenant Gail Halvorsen, one of the many airlift pilots"),"fate":{"inWindow":True,"outcome":"his candy drops became Operation Little Vittles","cite":c(B+"79","immediately expanded it into \"Operation Little Vittles\"")}},
  {"id":"a4","name":"Berlin unloading crews","role":"local civilians who unloaded planes and repaired runways","goal":"keep the city alive",
   "cite":c(B+"57","The Berliners themselves solved the problem of the lack of manpower."),"fate":{"inWindow":True,"outcome":"set unloading records","cite":c(B+"57","a twelve-man crew unloaded the same quantity in five minutes")}},
  {"id":"a5","name":"Joseph Stalin / Soviet military administration","role":"blockading power","goal":"stop the new currency and Western plans for Germany",
   "cite":c(B+"31","Stalin ordered Soviet troops to block all rail and barge traffic"),"fate":{"inWindow":True,"outcome":"lifted the blockade","cite":c(B+"82","The Soviet blockade of Berlin was lifted")}},
  {"id":"a6","name":"Curtis LeMay","role":"US air commander in Europe","goal":"an aggressive answer",
   "cite":c(B+"32","reportedly favored an aggressive response to the blockade"),"fate":{"inWindow":True,"outcome":"plan vetoed","cite":c(B+"32","Washington vetoed the plan")}},
 ],
 "companions":[
  {"actorId":"a2","relationToLeader":"airlift chief","diedInWindow":False,"turnedInWindow":False,"personality":"Strict, precise, obsessed with timing.",
   "cite":c(B+"47","He envisioned operations at 3-minute intervals daily")},
  {"actorId":"a3","relationToLeader":"one of the pilots","diedInWindow":False,"turnedInWindow":False,"personality":"Kind, playful, keeps his promises.",
   "cite":c(B+"78","He replied, \"I'll wiggle my wings.\"")},
  {"actorId":"a4","relationToLeader":"the city's own workers","diedInWindow":False,"turnedInWindow":False,"personality":"Tired, proud, hungry; they work for extra rations.",
   "cite":c(B+"57","who were given additional rations in return"),
   "couldHaveTurned":{"plausible":True,"because":"the Soviets hoped hungry West Berliners would pressure the West to give in","cite":c(B+"87","West Berliners, suffering under the increasing shortages, would pressure the Western Allies")}},
 ],
 "timeline":[
  {"date":"21 June 1948","event":"The Deutsche Mark is introduced; the Soviets refuse it in Berlin.","cite":c(B+"28","the Soviets refused to permit its use as legal tender in Berlin")},
  {"date":"24 June 1948","event":"All rail and barge traffic into West Berlin is blocked; only the air corridors stay open.","cite":c(B+"31","As there were only agreements for air corridors, those remained open.")},
  {"date":"26 June 1948","event":"The airlift starts, expected to last three weeks.","cite":c(B+"35","the airlift was expected to last three weeks")},
  {"date":"July 1948","event":"Washington doubts it can work.","cite":c(B+"43","the air operation is doomed to failure.")},
  {"date":"17 July 1948","event":"Halvorsen meets children at Tempelhof and promises candy.","cite":c(B+"77","he promised the next time he returned he would drop off more")},
  {"date":"13 August 1948","event":"Black Friday: crashes and stacking in bad weather; Tunner brings in one-chance landings.","cite":c(B+"52","each sortie would have only one chance to land in Berlin")},
  {"date":"autumn 1948","event":"Winter needs coal; a new airport is built by hand at Tegel in under 90 days.","cite":c(B+"65","the first runway was mostly built by hand")},
  {"date":"December 1948","event":"West Berliners vote heavily against the communist parties.","cite":c(B+"87","almost 85 percent of West Berliners voted against communist parties")},
  {"date":"15-16 April 1949","event":"The Easter Parade record: 12,941 tons in one day.","cite":c(B+"72","12,941 tons of coal had been delivered in 1,383 flights")},
  {"date":"12 May 1949","event":"The blockade is lifted.","cite":c(B+"82","lifted at one minute after midnight on 12 May 1949")},
 ],
 "decisions":[
  {"id":"d1","decider":"a1","situation":"Land routes are cut.",
   "optionsOnTheTable":[{"option":"Supply the city by air","cite":c(B+"35","Clay gave the order to launch Operation Vittles")},
                        {"option":"Force a way through on the ground","cite":c(B+"32","ground troops attempted to reach Berlin")}],
   "chosen":"Airlift","why":"avoid starting a war","couldntKnow":"whether an airlift could feed a whole city for months",
   "cite":c(B+"32","He believed that Stalin did not want a war")},
  {"id":"d2","decider":"a2","situation":"Bad weather and stacking cause chaos.",
   "optionsOnTheTable":[{"option":"One chance to land, no stacking","cite":c(B+"52","Stacking was eliminated.")},
                        {"option":"Keep stacking planes over the city","cite":c(B+"51","were stacked above Berlin by air traffic control")}],
   "chosen":"New strict rules","why":"safety and speed","cite":c(B+"52","Accident rates and delays dropped immediately.")},
  {"id":"d3","decider":"a2","situation":"A pilot is dropping candy for children.",
   "optionsOnTheTable":[{"option":"Approve and expand it","cite":c(B+"79","he approved of the gesture")},
                        {"option":"Stop it","cite":c(B+"79","His commanding officer was upset when the story appeared in the news")}],
   "chosen":"Approve and expand","why":"goodwill","cite":c(B+"80","became a major propaganda success")},
  {"id":"d4","decider":"a1","situation":"Winter needs far more coal.",
   "optionsOnTheTable":[{"option":"Build a new airport","cite":c(B+"65","France agreed to build a complete, new and larger airport")},
                        {"option":"Bring bigger planes and more coal","cite":c(B+"61","the need for additional coal to heat the city dramatically increased")}],
   "chosen":"Build Tegel and upgrade runways","why":"more landings","cite":c(B+"66","demonstrated that the Soviet blockade could not keep anything out of Berlin")},
  {"id":"d5","decider":"a2","situation":"The airlift runs smoothly; crews risk getting complacent.",
   "optionsOnTheTable":[{"option":"A record-breaking day","cite":c(B+"71","on Easter Sunday, the airlift would break all records")},
                        {"option":"Keep the steady routine","cite":c(B+"71","By April 1949, airlift operations were running smoothly")}],
   "chosen":"Easter Parade","why":"spirit of competition","cite":c(B+"72","tonnage increased from 6,729 tons to 8,893 tons per day thereafter")},
 ],
 "outcome":"The Soviets lifted the blockade on 12 May 1949 and a settlement was reached on Western terms.",
 "plausibleCounterfactuals":["SPECULATION: forcing an armed convoy down the autobahn could have started a war.","SPECULATION: without the counter-blockade the Soviet zone would have suffered less."],
 "sideOptions":[{"actor":"a1","why":"recommended: defending a city with food, not weapons","concerns":"none major","policyStatus":"allowed"},
                {"actor":"a5","why":"","concerns":"Soviet Union 1917-1991 is discouraged in sides-policy","policyStatus":"discouraged"}],
 "contentFlags":[],
 "filters":["Crash deaths (101 in total) are mentioned only as 'some carriers were lost' and never shown.","No bombers, no weapons; the aggressive plan is shown only as 'force the road with guards'.","The 'Fräuleins' quote is omitted."]
}
g=json.load(open('/workspace/clanfall/pipeline-wt/pipeline/grounding/ridge-airlift/passages.json'))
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
