import json, sys
sys.path.insert(0, "/workspace/clanfall/gen")
from costly_win_lib import ch
from common import strip_unread

beats = [
 {"id": "b1-big-plan", "turn": 1, "speaker": "envoy", "speakerFaction": "big", "speakerLeader": "big",
  "text": "The great meeting begins. Quick-Quill of the Big Dens stands up. 'Let us make two councils for the whole League. In both, a den with more cats gets more votes.' The Small Dens hiss.",
  "plain": "A leader from the big dens wants bigger dens to get more votes. The small dens are angry.",
  "choices": [
   ch("back-big", "Cheer for the Big-Den plan", "Say more cats should mean more votes.",
      meters={"unity": -5}, rel={"big": 20, "tiny": -20, "farfield": 5},
      after="Quick-Quill nods at you. Across the room, Hot-Tail glares."),
   ch("back-small", "Speak up for one vote per den", "Say every den should count the same.",
      meters={"honor": 5, "unity": -5}, rel={"tiny": 20, "big": -20},
      after="The Small Dens thump their tails. Quick-Quill frowns and writes something down."),
   ch("listen", "Listen, and ask good questions", "Do not pick a side yet.",
      meters={"food": -5, "unity": 5}, rel={"big": 5, "tiny": 5},
      after="You ask how the two councils would work. Both sides think you might agree with them.", hist=True),
  ]},
 {"id": "b2-idea", "turn": 3, "speaker": "deputy", "speakerCompanion": "quill",
  "text": "Back in your room, Quill-Paw draws two circles. 'What if we mix the plans? In the Big Council, more cats means more votes. In the Equal Council, every den gets the same.'",
  "plain": "Your friend has an idea that mixes both plans. One council counts cats, the other counts dens.",
  "choices": [
   ch("share-now", "Share the mixed plan tomorrow", "Say it out loud, even if they laugh.",
      meters={"honor": 10, "food": -5}, rel={"tiny": 10, "big": -5}, trust={"quill": 10}, flags=["idea_shared"],
      after="You stand up and explain the two councils. A few cats laugh. A few cats think about it.", hist=True),
   ch("save-idea", "Keep the idea for later", "Wait until everyone is tired of fighting.",
      meters={"unity": 5}, trust={"quill": -5},
      after="Quill-Paw folds up his drawing. 'Later, then. But do not wait too long.'"),
   ch("pick-small", "Join the Small Dens instead", "Mixing plans is too hard. Pick a side.",
      meters={"strength": 5, "unity": -5}, rel={"tiny": 20, "big": -15}, trust={"quill": -10},
      after="Hot-Tail is pleased. Quill-Paw puts his drawing in his bag."),
  ]},
 {"id": "b3-small-plan", "turn": 4, "speaker": "envoy", "speakerFaction": "tiny", "speakerLeader": "tiny",
  "text": "Now the Small Dens bring their own plan. One council, and every den gets one vote, just like the old League. The Big Dens want to vote it down at once.",
  "plain": "The small dens want to keep things almost the same. The big dens want to say no.",
  "choices": [
   ch("vote-down", "Vote with the Big Dens", "The old way did not work.",
      meters={"strength": 5}, rel={"big": 15, "tiny": -15},
      after="The Small-Den plan loses. Hot-Tail says nothing, but his tail is lashing.", hist=True),
   ch("vote-up", "Vote with the Small Dens", "Stand by the little dens.",
      meters={"honor": 5}, rel={"tiny": 15, "big": -15},
      after="The Small-Den plan still loses. But the small dens saw you stand with them."),
   ch("sit-together", "Ask both leaders to eat together first", "A meal before the vote. Slower, but friendlier.",
      meters={"food": -10, "honor": 5}, rel={"big": 10, "tiny": 10},
      delayed={"inTurns": 4, "text": "Quick-Quill and Hot-Tail still remember that meal. Both send baskets of food to Pine-Hill's room.", "effects": {"relations": {"big": 5, "tiny": 5}, "meters": {"food": 10}}},
      after="They chew in silence at first. Then they argue about fish, and both laugh."),
  ]},
 {"id": "b4-angry", "turn": 6, "speaker": "envoy", "speakerFaction": "tiny", "speakerLeader": "tiny",
  "text": "Hot-Tail jumps onto a bench. 'I do not trust you big dens! Give you power and you will crush us. Sooner than that, we will find friends outside the League!'",
  "plain": "A small-den leader shouts that he does not trust the big dens. He says the small dens might leave.",
  "choices": [
   ch("hear-him", "Sit with Hot-Tail and hear his fear", "Ask what would make the small dens feel safe.",
      meters={"food": -5, "honor": 5}, rel={"tiny": 15},
      delayed={"inTurns": 3, "text": "Hot-Tail tells the Small Dens, 'Pine-Hill listened to us.' Small-Den hunters bring you food, and their guards help yours.", "effects": {"relations": {"tiny": 10}, "meters": {"unity": 5, "food": 5, "strength": 5}}},
      after="Hot-Tail talks for a long time. At the end he says, 'Just do not let them swallow us.'"),
   ch("hush-him", "Tell him to calm down and sit", "Shouting will not help anyone.",
      meters={"unity": 5, "honor": -10}, rel={"big": 10, "tiny": -15},
      after="Hot-Tail sits, still shaking. The Big Dens look pleased."),
   ch("let-it-pass", "Let the shouting pass", "Everyone is hot and tired.",
      meters={"strength": -5}, rel={"tiny": -5, "big": -5},
      after="The room grows quiet and sour. Nobody trusts anybody now.", hist=True),
  ]},
 {"id": "b5-tie", "turn": 7, "speaker": "elder", "speakerCompanion": "kite",
  "text": "The big vote is a tie: five dens yes, five dens no, and one den split. Old-Kite rubs his sore paws. 'Stuck. Now what?'",
  "plain": "The vote is a tie. Nobody wins, and the meeting is stuck.",
  "choices": [
   ch("committee", "Ask a small group to find a deal", "One cat from each den.",
      meters={"unity": 5, "food": -5}, flags=["committee"],
      after="Eleven cats, one from each den, go off to find a deal. Old-Kite goes too.", hist=True),
   ch("all-night", "Keep everyone talking all night", "Nobody sleeps until it is settled.",
      meters={"strength": 10, "unity": -10}, kill=["kite"], rel={"big": -5, "tiny": -5},
      after="The room is hot and shut tight. Near dawn, Old-Kite cannot get up from his bench."),
   ch("rest-days", "Give everyone three days off", "Cool heads, later.",
      meters={"food": 10, "strength": -10}, rel={"farfield": 5},
      after="The cats go home to rest. The guards on the far border wait for their pay."),
  ]},
 {"id": "b6-kite-idea", "turn": 8, "speaker": "elder", "speakerCompanion": "kite",
  "conditions": [{"flag": "committee"}, {"alive": "kite"}],
  "text": "In the small group, Old-Kite has an idea. 'The Big Dens fear the Equal Council will spend their food. So let food rules start only in the Big Council. Then they can say yes.'",
  "plain": "An old friend has an idea to make the big dens happier with the mixed plan.",
  "choices": [
   ch("add-kite", "Add Old-Kite's food rule", "Give the Big Dens something they want.",
      meters={"unity": 5}, rel={"big": 15, "tiny": -5}, trust={"kite": 10}, flags=["food_rule"],
      after="The small group writes it down: two councils, and food rules start in the Big Council.", hist=True),
   ch("plain-plan", "Keep the plan simple", "No extra rules. It is fair as it is.",
      meters={"honor": 5}, rel={"tiny": 5, "big": -10}, trust={"kite": -5},
      after="Old-Kite shrugs. 'Simple is good. But the Big Dens will grumble.'"),
  ]},
 {"id": "b6-stuck", "turn": 8, "speaker": "deputy", "speakerCompanion": "quill",
  "text": "Days pass and nothing moves. Quill-Paw sighs. 'Our den needs news. I could run home tonight and ask them what to do, but the rivers are high from the storms.'",
  "plain": "The meeting is still stuck. Your friend offers a dangerous trip home for advice.",
  "choices": [
   ch("send-quill", "Send Quill-Paw home tonight", "Brave, but the rivers are high.",
      meters={"unity": 10, "honor": 5}, kill=["quill"],
      after="Quill-Paw sets off into the rain. The river is wider than anyone thought."),
   ch("write-home", "Write a letter instead", "Slower, but safe.",
      meters={"food": -5, "unity": 5}, rel={"big": 5, "tiny": 5},
      after="A week later the answer comes: 'Find a fair middle. We trust you.'", hist=True),
   ch("push-mix", "Push your mixed plan again", "Tell the room it is the only way out.",
      meters={"honor": 5, "food": -5}, rel={"tiny": 10, "big": -5}, flags=["idea_shared"],
      after="Some cats roll their eyes. A few more nod."),
  ]},
 {"id": "b7-walkout", "turn": 10, "speaker": "scout",
  "text": "A messenger runs in. 'Two of the River-Mouth cats are packing their bags! They say this meeting is going too far, and they are going home.'",
  "plain": "Some cats from one den want to quit the meeting and go home.",
  "choices": [
   ch("ask-stay", "Ask them to stay until the vote", "Promise their worries will be heard.",
      meters={"food": -5, "honor": 5}, rel={"rivermouth": 25}, trust={"quill": 5},
      delayed={"inTurns": 1, "text": "The River-Mouth cats who stayed bring smoked fish from their river. 'For Pine-Hill, who asked us to stay.'", "effects": {"meters": {"food": 10, "strength": 5}}},
      after="They grumble, but they unpack. 'Until the vote,' they say."),
   ch("let-go", "Let them go home", "We cannot make them stay.",
      meters={"unity": 5}, rel={"rivermouth": -20},
      after="They leave. Now River-Mouth cannot vote at all.", hist=True),
   ch("promise", "Promise River-Mouth a bigger say", "Say anything to keep them.",
      meters={"honor": -15}, rel={"rivermouth": 20, "tiny": -5},
      after="They stay. But you promised something you cannot really give."),
  ]},
 {"id": "b8-vote", "turn": 12, "speaker": "elder",
  "text": "The last day. Your mixed plan is on the table: a Big Council that counts cats, and an Equal Council where every den counts the same. It is time to call a vote.",
  "plain": "Time for the final vote. Your plan mixes both ideas.",
  "choices": [
   ch("call-vote", "Call the vote on the two councils", "Find out if the middle way wins.",
      meters={"honor": 5}, flags=["vote_called"],
      after="One by one, the dens answer.", hist=True),
   ch("big-vote", "Call a vote on the Big-Den plan", "The Big Dens are strongest. Go with them.",
      meters={"strength": 10, "honor": -10}, rel={"big": 10, "tiny": -20}, flags=["big_vote"],
      after="One by one, the dens answer."),
   ch("put-off", "Put the vote off again", "Not yet. Everyone needs a rest.",
      meters={"food": 10, "unity": -5},
      after="The cats pack up for a break. Nothing is decided."),
  ]},
]

pool = [
 {"id": "p-heat", "weight": 3, "once": True, "speaker": "healer",
  "text": "The meeting room is boiling hot. The windows are nailed shut so nobody outside can hear. The healer says, 'Open one window, or someone will faint.'",
  "plain": "The room is very hot and shut tight to keep talk secret. Open a window?",
  "choices": [
   ch("open-window", "Open one window a crack", "Cooler, but cats outside might hear.",
      meters={"strength": 5, "honor": -5}, after="A little breeze comes in. So does a nosy sparrow."),
   ch("keep-shut", "Keep the windows shut", "The talks must stay secret.",
      meters={"strength": -5, "honor": 5}, after="Everyone sweats. Nothing leaks out.", hist=True),
  ]},
 {"id": "p-gossip", "weight": 3, "once": True, "speaker": "scout",
  "text": "A gossip cat from the market grabs your sleeve. 'What are they saying in there? Tell me and I will tell everyone your den is the wisest!'",
  "plain": "Someone outside wants you to tell secrets from the meeting.",
  "choices": [
   ch("tell", "Tell a little", "Your den would look good.",
      meters={"unity": 10, "honor": -10}, rel={"big": -5, "tiny": -5}, after="By evening, the whole town is talking. The meeting is not pleased."),
   ch("keep-secret", "Keep the promise of secrecy", "You gave your word.",
      meters={"honor": 5, "unity": -5}, after="The gossip cat stomps off.", hist=True),
  ]},
 {"id": "p-far-field", "weight": 3, "once": True, "speaker": "envoy", "speakerFaction": "farfield", "speakerLeader": "farfield",
  "text": "Long-Stride of the Far-Field Dens finds you. 'We are small now, but our lands are growing fast. Soon we will be big. Why should we side with the small dens?'",
  "plain": "A leader of growing dens thinks they will be big soon. Should they help your plan?",
  "choices": [
   ch("listen-south", "Promise to think about their growth", "Take time to understand them.",
      meters={"food": -5}, rel={"farfield": 15}, after="Long-Stride nods. 'At least Pine-Hill listens.'", hist=True),
   ch("argue-south", "Tell them to wait their turn", "They are small today.",
      meters={"unity": 5}, rel={"farfield": -15}, after="Long-Stride walks off, tail high."),
  ]},
 {"id": "p-home", "weight": 3, "once": True, "speaker": "kit",
  "text": "A kit from Pine-Hill brings a letter. 'Mother says the hunters miss you. The fields need help. Can some of you come home?'",
  "plain": "Your den at home needs help with the hunting.",
  "choices": [
   ch("send-some", "Send two cats home to hunt", "Fewer voices here, more food there.",
      meters={"food": 15, "unity": -5, "strength": -5}, after="Two cats wave goodbye. The den will eat better."),
   ch("all-stay", "Everyone stays at the meeting", "This meeting matters more.",
      meters={"food": -5, "unity": 5}, after="You write back, 'Soon. We promise.'", hist=True),
  ]},
 {"id": "p-hungry", "weight": 12, "speaker": "healer",
  "conditions": [{"meter": "food", "op": "<=", "value": 30}],
  "text": "The healer counts the food bags. 'Our den has been away too long. If we do not get food soon, we will have to go home and leave the meeting.'",
  "plain": "Your food is almost gone. Fix it now, or you could lose.",
  "choices": [
   ch("trade-help", "Help the town cats for food", "Work in the market between meetings.",
      meters={"food": 20, "strength": -10}, after="You carry baskets all morning. The town cats pay in fish."),
   ch("tighten", "Eat less and keep going", "Make it last.",
      meters={"food": 5, "unity": -10}, after="Small bowls for everyone. Tummies grumble.", hist=True),
  ]},
 {"id": "p-quarrel", "weight": 12, "speaker": "deputy", "speakerCompanion": "quill",
  "conditions": [{"meter": "unity", "op": "<=", "value": 30}, {"alive": "quill"}],
  "text": "Your own Pine-Hill cats are arguing in the hall. Quill-Paw says, 'Half of us want to go home. If we split, our den cannot vote at all.'",
  "plain": "Your own cats are fighting. Bring them together now, or you could lose.",
  "choices": [
   ch("talk-it-out", "Sit everyone down and talk it out", "Hear every worry, one by one.",
      meters={"unity": 20, "food": -5}, after="It takes all evening. By the end, Pine-Hill speaks with one voice."),
   ch("just-decide", "Decide for them", "No time for talk.",
      meters={"unity": 5, "honor": -10}, after="They go quiet. They do not look happy.", hist=True),
  ]},
 {"id": "p-quarrel-alone", "weight": 12, "speaker": "elder",
  "conditions": [{"meter": "unity", "op": "<=", "value": 30}, {"dead": "quill"}],
  "text": "Your own Pine-Hill cats are arguing in the hall. 'Half of us want to go home,' an old cat says. 'If we split, our den cannot vote at all.'",
  "plain": "Your own cats are fighting. Bring them together now, or you could lose.",
  "choices": [
   ch("talk-it-out-2", "Sit everyone down and talk it out", "Hear every worry, one by one.",
      meters={"unity": 20, "food": -5}, after="It takes all evening. By the end, Pine-Hill speaks with one voice."),
   ch("just-decide-2", "Decide for them", "No time for talk.",
      meters={"unity": 5, "honor": -10}, after="They go quiet. They do not look happy.", hist=True),
  ]},
 {"id": "p-border", "weight": 12, "speaker": "scout",
  "conditions": [{"meter": "strength", "op": "<=", "value": 30}],
  "text": "A guard from the far border arrives, thin and dusty. 'Nobody has paid us for months. Outside clans are sniffing at our fences. How much longer?'",
  "plain": "The border guards have not been paid. Help them now, or you could lose.",
  "choices": [
   ch("pay-guards", "Send Pine-Hill food to the guards", "Your den pays, even if others do not.",
      meters={"strength": 20, "food": -10}, after="The guard thanks you and hurries back with full bags."),
   ch("ask-wait", "Ask them to wait a bit longer", "The meeting will fix it soon.",
      meters={"strength": 5, "honor": -5}, after="The guard sighs and goes back.", hist=True),
  ]},
 {"id": "p-word", "weight": 12, "speaker": "elder",
  "conditions": [{"meter": "honor", "op": "<=", "value": 30}],
  "text": "An old cat pulls you aside. 'The other dens say Pine-Hill changes its mind like the wind. Soon nobody will listen to us.'",
  "plain": "Nobody trusts your word. Fix it now, or you could lose.",
  "choices": [
   ch("own-up", "Say sorry in front of everyone", "Admit where you were unfair.",
      meters={"honor": 20, "unity": -5}, after="It is hard to say. But the room listens to you again."),
   ch("ignore", "Ignore the talk", "They will forget.",
      meters={"unity": 5}, after="The whispers do not stop.", hist=True),
  ]},
]

endings = [
 {"id": "collapse-food", "title": "Called Home", "collapseMeter": "food", "bonus": -100,
  "text": "Your den ran out of food, and you had to go home before the vote. The meeting went on without Pine-Hill."},
 {"id": "collapse-unity", "title": "A Split Den", "collapseMeter": "unity", "bonus": -100,
  "text": "Your own cats could not agree. With Pine-Hill split, your den lost its vote, and nobody listened to your plan."},
 {"id": "collapse-strength", "title": "Open Borders", "collapseMeter": "strength", "bonus": -100,
  "text": "The unpaid border guards gave up and went home. Outside clans pushed in, and the League had to stop the meeting."},
 {"id": "collapse-honor", "title": "Nobody Listens", "collapseMeter": "honor", "bonus": -100,
  "text": "Pine-Hill had broken too many promises. When you stood up to speak, the other dens just talked over you."},
 {"id": "wide-yes", "title": "Everyone in the Middle", "bonus": 75,
  "conditions": [{"flag": "vote_called"}, {"relation": "big", "op": ">=", "value": 15}, {"relation": "tiny", "op": ">=", "value": 15}, {"relation": "rivermouth", "op": ">=", "value": 5}],
  "text": "Unlike in real history, the vote was not close. Big dens and small dens both said yes, and River-Mouth stayed to vote too. The new League starts as friends."},
 {"id": "narrow-yes", "title": "Won by One", "bonus": 30,
  "conditions": [{"flag": "vote_called"}, {"relation": "tiny", "op": ">=", "value": -10}],
  "text": "Your two councils won by just one den. Many Big-Den cats were cross. But the meeting was saved, and the League could keep working."},
 {"id": "big-win", "title": "The Big Dens Win", "bonus": 5,
  "conditions": [{"flag": "big_vote"}, {"relation": "big", "op": ">=", "value": 10}],
  "text": "Unlike in real history, the Big-Den plan won. The small dens went home angry, and some of them never came back to the League."},
 {"id": "no-deal", "title": "No Deal", "bonus": 0,
  "text": "The summer ended with no deal. The dens went home still arguing, and the old League limped on."},
]

companions = [
 {"id": "quill", "name": "Quill-Paw", "role": "deputy", "historicalFate": "survived",
  "memorial": "Quill-Paw always had a quill behind his ear and a new idea in his head.",
  "onDeath": {"meters": {"unity": -10, "honor": -5}},
  "blurb": "Your young helper from Pine-Hill. Quick, clever, full of plans.",
  "background": "He is a lawyer cat, good with words. He helps you find a way both sides can accept."},
 {"id": "kite", "name": "Old-Kite", "role": "elder" if False else "friend", "historicalFate": "survived",
  "memorial": "Old-Kite was the oldest cat at the meeting, and the one who laughed the most.",
  "onDeath": {"meters": {"unity": -10, "strength": -5}},
  "blurb": "The oldest and wisest cat at the meeting. His paws hurt, but his mind is sharp.",
  "background": "He comes from one of the Big Dens, but he wants everyone to agree. He is famous for clever ideas and kites."},
]

ep = {
 "schemaVersion": 1, "id": "council-splits", "title": "The Council Splits", "turns": 12,
 "factions": [
  {"id": "player", "name": "Pine-Hill Den"},
  {"id": "big", "name": "Big Dens", "startRelation": 0,
   "leader": {"name": "Quick-Quill", "look": "small-sharp", "blurb": "A small cat with a huge plan. He speaks for the Big Dens.",
              "background": "He has read every book about councils. He wants a strong League where bigger dens get more votes."}},
  {"id": "tiny", "name": "Small Dens", "startRelation": 0,
   "leader": {"name": "Hot-Tail", "look": "big-loud", "blurb": "A loud, worried leader of the Small Dens.",
              "background": "His den is tiny. He fears the big dens will boss the small ones around."}},
  {"id": "farfield", "name": "Far-Field Dens", "startRelation": 0,
   "leader": {"name": "Long-Stride", "look": "tall-calm", "blurb": "Leader of dens that are small now but growing fast.",
              "background": "Far-Field lands are wide. They expect to be big soon, so they like the Big-Den plan."}},
  {"id": "rivermouth", "name": "River-Mouth Den", "startRelation": 0,
   "leader": {"name": "Grey-Yew", "look": "grey-grumpy", "blurb": "A big den whose cats do not want a strong League.",
              "background": "Two of its three cats think this meeting is going too far."}},
 ],
 "intro": {
  "trueStoryFrom": "about 239 years ago",
  "tagline": "Big dens and small dens argue over who gets a voice. Can you find the middle?",
  "premise": "After the long war, the dens made a League. Each den gets one vote. But the League is weak: it cannot pay its border guards. This summer, every den meets to fix it. Big dens and small dens want different rules.",
  "goal": "Get big and small dens to agree on a fair way to vote.",
  "map": "Twelve dens meet in one hot, shut room in the middle of the League lands. Big dens, small dens and fast-growing Far-Field dens all sit together.",
  "you": "Leader of Pine-Hill, a middle-sized den. Patient, practical, and good at finding the middle.",
  "yourClan": {"blurb": "Pine-Hill Den: a middle-sized den, not big and not small.",
               "background": "Pine-Hill cats are farmers and traders. They want the League to work, and they want small dens to be safe."},
  "rivals": [
   {"factionId": "big", "blurb": "Big Dens: they want more votes for dens with more cats."},
   {"factionId": "tiny", "blurb": "Small Dens: they want one vote for every den."},
   {"factionId": "farfield", "blurb": "Far-Field Dens: small now, but growing fast."},
   {"factionId": "rivermouth", "blurb": "River-Mouth Den: some of its cats want to go home."},
  ],
  "glossary": [
   {"term": "League", "meaning": "A group of dens that promised to help each other."},
   {"term": "council", "meaning": "A group of cats who meet to make rules for everyone."},
   {"term": "vote", "meaning": "When every den says yes or no, and the side with more wins."},
   {"term": "compromise", "meaning": "A deal where each side gets some of what it wants."},
  ]},
 "startMeters": {"food": 50, "unity": 45, "strength": 50, "honor": 45},
 "companions": companions, "beats": beats, "pool": pool, "endings": endings,
 "reveal": {
  "realEvent": "The Great Compromise at the Constitutional Convention",
  "when": "May to July 1787",
  "where": "Philadelphia, United States",
  "factionMap": {"player": "Connecticut delegation (Roger Sherman)", "big": "The large states (James Madison)", "tiny": "The small states (Gunning Bedford Jr.)",
                 "farfield": "North Carolina, South Carolina and Georgia", "rivermouth": "New York"},
  "companionMap": {"quill": "Oliver Ellsworth", "kite": "Benjamin Franklin"},
  "whatHappened": "",
  "whatTheyCouldntKnow": "",
  "beatNotes": {},
  "sources": [
   {"title": "Connecticut Compromise — Wikipedia", "url": "https://en.wikipedia.org/wiki/Connecticut_Compromise"},
   {"title": "Constitutional Convention (United States) — Wikipedia", "url": "https://en.wikipedia.org/wiki/Constitutional_Convention_(United_States)"},
  ]},
 "review": {"status": "draft", "notes": "Agent-as-LLM draft (pipeline/briefs/great-compromise.json). Council-and-rivals crisis; replaces the WWII may-1940 topic for this slot at the parent's request. Player side: Connecticut (Roger Sherman), set from suggestedSide under Stan's delegation; confirm. Distinct mechanic: count the votes. Support from each bloc is tracked as relations; every choice that pleases one bloc costs the other, and only building support on both sides (plus keeping River-Mouth in the room) beats history's one-vote win. The Three-Fifths Compromise is not in the allegory; the reveal names it plainly in one sentence. Please review that choice."}
}

KIND = {"sit-together", "hear-him", "ask-stay", "listen-south", "talk-it-out", "talk-it-out-2", "own-up", "write-home"}
HARSH = 2.0
for card in ep["beats"] + ep["pool"]:
    for c in card["choices"]:
        if c.get("historical") or c["id"] in KIND: continue
        m = c["effects"].get("meters", {})
        for k, v in list(m.items()):
            if v < 0: m[k] = max(-25, int(round(v * HARSH / 5.0)) * 5)
LATE = {"strength": -7}  # the longer it drags on, the worse the unpaid borders get
UPKEEP = {"food": -3, "strength": -4}
for bt in ep["beats"]:
    if bt["turn"] < 3: continue
    for c in bt["choices"]:
        m = c["effects"].setdefault("meters", {})
        up = dict(UPKEEP, **(LATE if bt["turn"] >= 7 else {}))
        for k, v in up.items():
            m[k] = max(-25, min(25, m.get(k, 0) + v))
            if m[k] == 0: del m[k]

R = ep["reveal"]
R["whatHappened"] = " ".join([
 "In the summer of 1787, delegates from twelve states met in Philadelphia to fix their weak government.",
 "The large states wanted more votes for states with more people.",
 "The small states wanted one equal vote for each state.",
 "On July 2, the vote was a tie: five states for, five against, and one divided.",
 "A committee with one delegate from each state looked for a deal.",
 "It used Roger Sherman's idea: votes by population in one house, and equal votes in the other.",
 "Benjamin Franklin added that money bills must start in the house chosen by population.",
 "On July 16, the Great Compromise passed by just one state, 5 to 4.",
 "The deal also had an unfair part, the Three-Fifths Compromise, about counting enslaved people.",
])
R["whatTheyCouldntKnow"] = " ".join([
 "Every vote was kept secret, so nobody outside the room knew how close it was.",
 "Nobody knew the compromise would last: each state still has an equal vote in the Senate today.",
])
R["beatNotes"] = {
 "b1-big-plan": "On May 29, Edmund Randolph proposed the Virginia Plan. Both houses would be based on population.",
 "b2-idea": "Roger Sherman proposed the mixed plan on June 11. It did not win at first.",
 "b3-small-plan": "William Paterson proposed the New Jersey Plan on June 15. It was rejected on June 19.",
 "b4-angry": "On June 30, Gunning Bedford Jr. said he did not trust the large states.",
 "b5-tie": "On July 2, the vote was a tie. The problem went to a committee.",
 "b6-kite-idea": "Benjamin Franklin proposed that money bills start in the House, to win the large states.",
 "b6-stuck": "The deal came from a committee of one delegate from each state.",
 "b7-walkout": "On July 10, two of the three New York delegates left. New York could not vote after that.",
 "b8-vote": "On July 16, the compromise passed 5 to 4.",
}
C = "connecticut-compromise#"; V = "constitutional-convention-united-states#"
R["citations"] = {
 "whatHappened": [[V+"1"], [C+"2"], [C+"3"], [C+"7"], [C+"8"], [V+"64"], [C+"9"], [C+"1", C+"11"], [V+"126", V+"127"]],
 "whatTheyCouldntKnow": [[V+"23"], [C+"14"]],
 "beatNotes.b1-big-plan": [[C+"2"], [C+"2"]],
 "beatNotes.b2-idea": [[V+"64"], [V+"64"]],
 "beatNotes.b3-small-plan": [[C+"3"], [C+"7"]],
 "beatNotes.b4-angry": [[V+"66", V+"67"]],
 "beatNotes.b5-tie": [[C+"7"], [C+"8"]],
 "beatNotes.b6-kite-idea": [[C+"9", V+"69"]],
 "beatNotes.b6-stuck": [[C+"8"]],
 "beatNotes.b7-walkout": [[V+"22"], [V+"22"]],
 "beatNotes.b8-vote": [[C+"11"]],
}
strip_unread(ep)
json.dump(ep, open(sys.argv[1], "w"), indent=2, ensure_ascii=False)
