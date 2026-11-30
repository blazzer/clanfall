import json, sys
S="siege-of-alexandria-47-bc#"; N="battle-of-the-nile-47-bc#"; C="cleopatra#"; P="ptolemy-xiii-theos-philopator#"
def c(p,q): return {"passage":p,"quote":q}
b={
 "topic":"caesar-3-alexandria","when":"48–47 BC","where":"Alexandria and the Nile Delta, Egypt",
 "playerSide":"Caesar (trapped with a small force in Alexandria)",
 "actors":[
  {"id":"a1","name":"Julius Caesar","role":"Roman general, trapped in the royal quarter","goal":"settle the quarrel between the royal siblings and hold out until help comes",
   "cite":c(S+"7","declared his intention to mediate the dispute between Ptolemy and his sister"),"fate":{"inWindow":False,"outcome":"left Egypt around April 47 BC","cite":c(C+"31","Caesar departed from Egypt around April 47 BC")}},
  {"id":"a2","name":"Cleopatra VII","role":"exiled queen, older sister","goal":"win back her throne",
   "cite":c(S+"10","she secreted herself into the royal quarter concealed by a laundry bag"),"fate":{"inWindow":True,"outcome":"made joint ruler with Ptolemy XIV","cite":c(C+"2","Caesar declared Cleopatra and her brother Ptolemy XIV joint rulers")}},
  {"id":"a3","name":"Ptolemy XIII","role":"boy-king, younger brother (about 14)","goal":"rule alone",
   "cite":c(S+"9","who at the time was no older than fourteen"),"fate":{"inWindow":True,"outcome":"drowned fleeing after the Battle of the Nile","cause":"accident (boat capsized while fleeing)","cite":c(C+"28","Ptolemy XIII drowned while trying to flee by boat.")}},
  {"id":"a4","name":"Pothinus","role":"regent and adviser of Ptolemy XIII","goal":"keep power behind the boy-king",
   "cite":c(S+"9","Pothinus, who acted as regent for Ptolemy"),"fate":{"inWindow":True,"outcome":"executed by Caesar during the siege","cause":"execution","cite":c(S+"17","had Pothınós executed")}},
  {"id":"a5","name":"Achillas","role":"commander of the royal army","goal":"destroy Caesar's force",
   "cite":c(S+"9","summoning Achillas and an army of some twenty thousand men"),"fate":{"inWindow":True,"outcome":"killed on Arsinoe's and Ganymedes' orders","cause":"murder","cite":c(S+"16","The two then successfully arranged his murder")}},
  {"id":"a6","name":"Arsinoe IV","role":"younger sister, proclaimed queen by the army","goal":"take the throne",
   "cite":c(S+"14","She joined the Egyptian army, which proclaimed her queen"),"fate":{"inWindow":True,"outcome":"captured; later paraded in Rome and exiled","cite":c(C+"28","Caesar paraded Arsinoe in his triumph in Rome")}},
  {"id":"a7","name":"Ganymedes","role":"Arsinoe's tutor, later army commander","goal":"win the siege",
   "cite":c(S+"18","The water had been contaminated by Ganymede who used seawater"),"fate":{"inWindow":True,"outcome":"may have been killed in the final battle","cite":c(C+"28","Ganymedes may have been killed in the battle")}},
  {"id":"a8","name":"Mithridates of Pergamum","role":"leader of the relief army","goal":"rescue Caesar",
   "cite":c(N+"4","Mithridates stormed and took the strategic city of Pelusium"),"fate":{"inWindow":True,"outcome":"survived; won with Caesar at the Nile","cite":c(N+"6","Caesar and Mithridates met 7 miles from Ptolemy's position")}},
  {"id":"a9","name":"Euphranor","role":"commander of Caesar's Rhodian ships","goal":"break through the narrow channel",
   "cite":c(S+"23","Euphranor, the commander of Caesar's Rhodian allies, convinced Caesar"),"fate":{"inWindow":True,"outcome":"held the channel; fleet won","cite":c(S+"23","Two Alexandrian ships were captured, three more were sunk")}},
  {"id":"a10","name":"Apollodorus of Rhodes","role":"Cleopatra's servant who carried her in","goal":"get the queen safely to Caesar",
   "cite":c(S+"10","In the company of her servant Apollodorus of Rhodes"),"fate":{"inWindow":True,"outcome":"no record of harm","cite":c(S+"10","In the company of her servant Apollodorus of Rhodes")}},
 ],
 "companions":[
  {"actorId":"a2","relationToLeader":"ally and royal guest","diedInWindow":False,"turnedInWindow":False,"personality":"Clever, brave, quick-tongued; speaks many languages, including the language of ordinary Egyptians.",
   "cite":c(C+"8","Cleopatra was the first Ptolemaic ruler known to have learned it"),"couldHaveTurned":{"plausible":True,"because":"her interest was her throne; had Caesar traded her away she would have sought other allies","cite":c(C+"22","she had traveled to Roman Syria with her younger sister, Arsinoe IV")}},
  {"actorId":"a9","relationToLeader":"allied sea captain","diedInWindow":False,"turnedInWindow":False,"personality":"Bold and practical; volunteers for the hardest job at sea.",
   "cite":c(S+"23","he and his men could push through and hold for long enough")},
  {"actorId":"a10","relationToLeader":"Cleopatra's trusted servant, go-between","diedInWindow":False,"turnedInWindow":False,"personality":"Quiet, loyal, clever with his hands; gets people where they need to go.",
   "cite":c(S+"10","In the company of her servant Apollodorus of Rhodes")},
 ],
 "timeline":[
  {"date":"spring 48 BC","event":"Ptolemy XIII and Pothinus drive Cleopatra out; civil war.","cite":c(P+"4","Ptolemy XIII and Pothinus managed to force Cleopatra to flee to Syria")},
  {"date":"28 Sep 48 BC","event":"Pompey is killed on landing in Egypt.","cite":c(C+"23","only to be ambushed and stabbed to death on 28 September 48 BC")},
  {"date":"Oct 48 BC","event":"Caesar lands with about 3,000 men and occupies the royal quarter.","cite":c(S+"6","with some three thousand men and eight hundred Germanic auxiliary horses")},
  {"date":"Oct 48 BC","event":"Caesar demands payment of the father's debt and offers to judge the dispute.","cite":c(S+"7","he demanded a ten million denarii payment towards a debt")},
  {"date":"Oct 48 BC","event":"Cleopatra is smuggled into the palace in a bag; Ptolemy riots; Caesar reads the will.","cite":c(S+"11","the will of King Ptolemy XII was read aloud by Caesar")},
  {"date":"late 48 BC","event":"Achillas's army of about 20,000 besieges the royal quarter.","cite":c(S+"9","Caesar, seeing he was outnumbered by Achillas's forces, confined himself")},
  {"date":"late 48 BC","event":"Caesar burns the Alexandrian fleet; the fire spreads to storehouses and part of the Library.","cite":c(S+"13","Caesar set fire to the Ptolemaic boats in the harbor as a distraction")},
  {"date":"late 48 BC","event":"Arsinoe escapes and is proclaimed queen; Achillas is killed; Ganymedes takes command.","cite":c(S+"16","upon his death, Ganymede assumed command of the army")},
  {"date":"late 48 BC","event":"Ganymedes spoils the water with seawater; Caesar's men dig new wells.","cite":c(S+"18","The contamination ultimately forced his men to have to dig new wells.")},
  {"date":"early 47 BC","event":"Rhodian ships under Euphranor hold the channel; Caesar wins the sea fight.","cite":c(S+"23","Four Rhodian ships sailed through the channel and formed a line")},
  {"date":"early 47 BC","event":"Fight for the Pharos bridge; Caesar swims to safety holding documents.","cite":c(S+"27","holding his left hand above water to save some important documents")},
  {"date":"early 47 BC","event":"The Alexandrians ask for Ptolemy; Caesar releases him and he rejoins the war.","cite":c(S+"28","Ptolemy XIII, feigning fear of being sent away, was released")},
  {"date":"Jan–Mar 47 BC","event":"Mithridates' relief army takes Pelusium and reaches the Nile; Battle of the Nile.","cite":c(N+"1","defeat those of the rival Queen Arsinoe IV and King Ptolemy XIII")},
 ],
 "decisions":[
  {"id":"d1","decider":"a1","situation":"Caesar arrives to find Pompey already killed by the boy-king's advisers, and the royal siblings at war.",
   "optionsOnTheTable":[{"option":"Stay, collect the father's debt and judge the quarrel","cite":c(S+"7","declared his intention to mediate the dispute between Ptolemy and his sister")},
                        {"option":"Side with the boy-king's court that had just tried to please him","cite":c(S+"5","They believed Caesar would be pleased by the removal of his adversary.")}],
   "chosen":"Stay, demand the debt and mediate","why":"Money for his civil war and control of a rich ally","couldntKnow":"that the court would summon an army of 20,000",
   "cite":c(S+"7","he demanded a ten million denarii payment towards a debt")},
  {"id":"d2","decider":"a1","situation":"Cleopatra is smuggled in to meet him.",
   "optionsOnTheTable":[{"option":"Back Cleopatra","cite":c(C+"25","Cleopatra VII proved more successful") if False else c(P+"6","Cleopatra VII proved more successful in winning Caesar's favor")},
                        {"option":"Hold to the father's will: both rule together","cite":c(S+"11","reinforcing the idea that the two should rule together")}],
   "chosen":"Publicly the will (joint rule); privately favour Cleopatra","why":"Calm the city while gaining a clever ally","cite":c(S+"11","Caesar publicly declared that he would honor Ptolemy XII Auletes's will")},
  {"id":"d3","decider":"a1","situation":"Outnumbered and attacked by land and sea in the royal quarter.",
   "optionsOnTheTable":[{"option":"Burn the enemy fleet in the harbour","cite":c(S+"13","Caesar set fire to the Ptolemaic boats in the harbor as a distraction")},
                        {"option":"Seize Pharos island to hold the harbour","cite":c(S+"13","sent a detachment to the island of Pharos to maintain control")}],
   "chosen":"Both: burn the fleet and hold Pharos","why":"Keep the sea open for reinforcements","couldntKnow":"that the fire would spread to the city's storehouses and Library",
   "cite":c(S+"20","Access to harbor exits was crucial")},
  {"id":"d4","decider":"a1","situation":"The water supply turns salty.",
   "optionsOnTheTable":[{"option":"Dig new wells near the shore","cite":c(S+"18","forced his men to have to dig new wells")},
                        {"option":"Calm the frightened soldiers","cite":c(S+"18","Caesar tried to put their discomfort to rest")}],
   "chosen":"Dig wells","why":"Water near the sea shore could still be fresh","cite":c(S+"18","naturally possessed veins of sweet water")},
  {"id":"d5","decider":"a1","situation":"Alexandrians offer peace if he hands back the boy-king.",
   "optionsOnTheTable":[{"option":"Release Ptolemy","cite":c(S+"28","Ptolemy XIII, feigning fear of being sent away, was released")},
                        {"option":"Keep him as a hostage","cite":c(S+"17","Caesar became fearful that he would kidnap Ptolemy")}],
   "chosen":"Release him","why":"Hope of peace; Ptolemy pretended he did not want to leave","couldntKnow":"that the boy would rejoin the war at once",
   "cite":c(S+"28","Caesar's excessive kindness was made absurd by the deceit of a boy")},
  {"id":"d6","decider":"a1","situation":"A relief army arrives in the Delta; the royal army waits at the Nile.",
   "optionsOnTheTable":[{"option":"March out to join the relief army","cite":c(N+"4","left a small garrison in Alexandria and hurried to meet them")},
                        {"option":"Send cavalry across the river ahead, unseen","cite":c(N+"6","Caesar had sent his Gallic and Germanic cavalry to ford the river")}],
   "chosen":"Join the relief army and attack across the river","why":"Strike before Ptolemy could attack Mithridates","cite":c(N+"6","Caesar arrived shortly afterwards, before Ptolemy could attack Mithridates' army")},
 ],
 "outcome":"Caesar and Cleopatra won the Battle of the Nile; Ptolemy XIII drowned fleeing; Cleopatra ruled with her younger brother Ptolemy XIV.",
 "plausibleCounterfactuals":["SPECULATION: keeping Ptolemy until the relief army came might have shortened the siege.","SPECULATION: a real joint rule, as the will said, might have calmed the city."],
 "sideOptions":[{"actor":"a1","why":"matches the episode card (a small band trapped in a foreign palace) and the Caesar arc","concerns":"Caesar is an invader here; the episode keeps that visible","policyStatus":"allowed"},
                {"actor":"a2","why":"a young exiled queen winning her throne back","concerns":"her side's key choices are made by Caesar","policyStatus":"allowed"}],
 "contentFlags":[],
 "filters":["Pompey's head is never mentioned; the Reveal says only that Pompey had been killed before Caesar arrived.",
            "Cleopatra's death (30 BC) is outside the window and never mentioned.",
            "Romance is presented as a political alliance; Caesarion is not mentioned.",
            "Pothinus's execution becomes 'sent away' in-world; the Reveal says he was put to death, plainly.",
            "Achillas's murder becomes 'Grey-Tutor took over the army' in-world.",
            "Arsinoe's later execution (after the window) is omitted.",
            "Theodotus's later torture is omitted."]
}
g=json.load(open('/workspace/clanfall/pipeline-wt/pipeline/grounding/caesar-3-alexandria/passages.json'))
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
walk(b)
print("BAD",bad)
json.dump(b,open(sys.argv[1],'w'),indent=1,ensure_ascii=False)
