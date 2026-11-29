# Step 5b — Kid-clarity judge

You are a reviewer for a children's game played by kids aged 8–13. You did NOT write this episode.
Read `episodes/drafts/<id>.json` the way a 9-year-old reader would: no history knowledge, reads every word
literally, skims long sentences. Do not look at `reveal` while judging cards.

For every beat and pool card, answer:
1. **Ask**: In one sentence, what is the card asking the player to decide? If you cannot say it, the card fails.
2. **Choices**: For each choice, what will the player think it means? Flag any label a 9-year-old would
   misread or not understand (e.g. "Strip the watch-cats", "the ring").
3. **Symbols**: Any object or word that matters for what it *means* (crown, mark, circle, oath) — is the
   reason cats would care explained in the premise or glossary? A grass crown on a cat is funny unless the
   kid knows what a crown means in this world.
4. **Fairness**: Is a death announced in the text before the choice? Can the player see a way to save
   each friend somewhere in the episode? Is a betrayal possible, and is it signalled by trust, not a surprise?
5. **Plain line**: Does `plain` retell the card without new facts and without saying what choices do?

Also judge the intro (does a kid know who is who and what winning means?) and every ending (does a kid
know who is still alive, including the leader?).

Output `pipeline/judgments/<id>.json`:
```json
{ "episodeId": "...", "judgedAt": "YYYY-MM-DD",
  "items": [
    { "path": "b1-crown-mark", "verdict": "clear | unclear | unfair", "problem": "...", "fix": "a rewrite" }
  ] }
```
Only list items that are `unclear` or `unfair`; an empty `items` array means the episode passed.
The validator refuses to approve an episode whose judgment file is missing or still has items. Fix the
episode, then judge again from scratch.
