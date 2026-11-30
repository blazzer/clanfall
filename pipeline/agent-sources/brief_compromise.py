import json, sys
H="hannibal-s-crossing-of-the-alps#"
def c(p,q): return {"passage":H+str(p),"quote":q}
C="connecticut-compromise#"; V="constitutional-convention-united-states#"
def c(p,q): return {"passage":p,"quote":q}
b={
 "topic":"great-compromise","when":"May–July 1787","where":"Philadelphia, United States",
 "playerSide":"Connecticut delegation (Roger Sherman)",
 "actors":[
  {"id":"a1","name":"Roger Sherman","role":"Connecticut delegate","goal":"a two-house compromise between large and small states",
   "cite":c(V+"64","originally been crafted and proposed by Sherman on June 11"),"fate":{"inWindow":True,"outcome":"his compromise passed","cite":c(C+"11","a compromise was reached on a 5–4 vote of the states")}},
  {"id":"a2","name":"Oliver Ellsworth","role":"Connecticut delegate","goal":"pass the compromise",
   "cite":c(C+"10","Oliver Ellsworth, a leading proponent of the Connecticut Compromise"),"fate":{"inWindow":True,"outcome":"survived","cite":c(V+"68","Oliver Ellsworth of Connecticut")}},
  {"id":"a3","name":"Benjamin Franklin","role":"Pennsylvania delegate","goal":"make the compromise acceptable to large states",
   "cite":c(C+"9","Benjamin Franklin modified Sherman's proposal"),"fate":{"inWindow":True,"outcome":"survived","cite":c(V+"69","Franklin proposed and the committee adopted a compromise")}},
  {"id":"a4","name":"James Madison","role":"Virginia delegate, leader of the large states","goal":"representation by population in both houses",
   "cite":c(C+"5","James Madison and Hamilton were two of the leaders"),"fate":{"inWindow":True,"outcome":"opposed the compromise and lost","cite":c(C+"10","each vigorously opposed the compromise")}},
  {"id":"a5","name":"Gunning Bedford Jr.","role":"Delaware delegate","goal":"protect the small states",
   "cite":c(V+"66","comments made on June 30 by Gunning Bedford Jr."),"fate":{"inWindow":True,"outcome":"small states got equal votes in one house","cite":c(C+"11","Every state was given equal representation")}},
  {"id":"a6","name":"John Lansing Jr. and Robert Yates","role":"New York delegates","goal":"stop a strong national government",
   "cite":c(V+"22","John Lansing Jr. and Robert Yates, abandoned the convention on July 10"),"fate":{"inWindow":True,"outcome":"left the convention","cite":c(V+"22","New York was unable to vote on any further proposals")}},
 ],
 "companions":[
  {"actorId":"a2","relationToLeader":"fellow Connecticut delegate","diedInWindow":False,"turnedInWindow":False,"personality":"Young, sharp lawyer who pushes the compromise.",
   "cite":c(C+"10","a leading proponent of the Connecticut Compromise")},
  {"actorId":"a3","relationToLeader":"ally from a large state","diedInWindow":False,"turnedInWindow":False,"personality":"Oldest delegate; witty peacemaker.",
   "cite":c(C+"9","to make it more acceptable to the larger states")},
 ],
 "timeline":[
  {"date":"May 29, 1787","event":"Randolph proposes the Virginia Plan: both houses by population.","cite":c(C+"2","Edmund Randolph of the Virginia delegation proposed the creation of a bicameral legislature")},
  {"date":"June 11, 1787","event":"Sherman proposes the two-house compromise.","cite":c(V+"64","proposed by Sherman on June 11")},
  {"date":"June 15, 1787","event":"Paterson proposes the New Jersey Plan.","cite":c(C+"3","on June 15, 1787, William Paterson of the New Jersey delegation propose")},
  {"date":"June 19, 1787","event":"The New Jersey Plan is rejected.","cite":c(C+"7","the delegates rejected the New Jersey Plan")},
  {"date":"June 30, 1787","event":"Bedford says the small states do not trust the large ones.","cite":c(V+"67","I do not, gentlemen, trust you.")},
  {"date":"July 2, 1787","event":"Deadlock: five for, five against, one divided; sent to a committee.","cite":c(C+"7","resulting in five states in favor, five opposed, and one divided")},
  {"date":"July 10, 1787","event":"Two New York delegates leave.","cite":c(V+"22","abandoned the convention on July 10")},
  {"date":"July 16, 1787","event":"The Great Compromise passes 5–4.","cite":c(C+"11","a compromise was reached on a 5–4 vote of the states")},
 ],
 "decisions":[
  {"id":"d1","decider":"a1","situation":"Large and small states are deadlocked over votes.",
   "optionsOnTheTable":[{"option":"Population in one house, equal votes in the other","cite":c(C+"9","each State should have one vote and no more")},
                        {"option":"Population in both houses (Virginia Plan)","cite":c(C+"2","proportional to its population")},
                        {"option":"Equal votes only (New Jersey Plan)","cite":c(C+"3","In response, on June 15, 1787")}],
   "chosen":"The two-house compromise","why":"protect both the people and the states","cite":c(V+"64","defending the rights and interests of the states")},
  {"id":"d2","decider":"a3","situation":"Large states dislike the compromise.",
   "optionsOnTheTable":[{"option":"Money bills start in the House","cite":c(C+"9","revenue bills originate in the House")},
                        {"option":"Leave the plan unchanged","cite":c(C+"9","partly because the larger states disliked it")}],
   "chosen":"Add the money-bill rule","why":"win large-state support","cite":c(V+"69","To gain large state support")},
  {"id":"d3","decider":"a6","situation":"The convention goes further than New York's delegates want.",
   "optionsOnTheTable":[{"option":"Leave the convention","cite":c(V+"22","with no intention of returning")},
                        {"option":"Stay and vote","cite":c(V+"22","required all three of its delegates to be present")}],
   "chosen":"Leave","why":"opposed the direction of the convention","cite":c(V+"22","abandoned the convention on July 10")},
  {"id":"d4","decider":"a1","situation":"The July 2 vote ends in a tie.",
   "optionsOnTheTable":[{"option":"Send the question to a committee of one delegate per state","cite":c(C+"8","The problem was referred to a committee consisting of one delegate from each state")},
                        {"option":"Keep debating on the floor","cite":c(C+"7","the Convention reached a deadlock")}],
   "chosen":"Committee","why":"break the deadlock","cite":c(C+"8","to reach a compromise")},
 ],
 "outcome":"On July 16, 1787 the Connecticut (Great) Compromise passed 5–4: representation by population in the House and equal votes per state in the Senate, with money bills starting in the House.",
 "plausibleCounterfactuals":["SPECULATION: earlier trust-building between large and small states could have produced a wider vote.","SPECULATION: keeping New York's delegates in the room would have changed the count."],
 "sideOptions":[{"actor":"a1","why":"recommended: suggested side; a mediator kids can follow","concerns":"none","policyStatus":"allowed"},
                {"actor":"a4","why":"","concerns":"large-state view","policyStatus":"allowed"},
                {"actor":"a5","why":"","concerns":"small-state view","policyStatus":"allowed"}],
 "contentFlags":["slavery: the Three-Fifths Compromise was adopted as part of the Connecticut Compromise"],
 "filters":["The Three-Fifths Compromise and slavery are not allegorised; the reveal names them plainly in one sentence as unfair. Operator review requested.","Franklin's and Ellsworth's possible deaths are fiction (both survived); they are savable and survive on the history path."]
}
g=json.load(open('/workspace/clanfall/pipeline-wt/pipeline/grounding/great-compromise/passages.json'))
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
