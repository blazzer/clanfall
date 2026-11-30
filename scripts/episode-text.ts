/** Print an episode's player-facing text in reading order (for human review and agent judging). */
import { readFileSync } from "node:fs";
import { EpisodeSchema } from "../schema/episode";
const ep = EpisodeSchema.parse(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
const fx = (e: Record<string, unknown>) => JSON.stringify(e);
console.log(`# ${ep.title} (${ep.turns} turns)\n${ep.intro?.premise}\nGOAL: ${ep.intro?.goal}\nMAP: ${ep.intro?.map}`);
for (const c of ep.companions ?? []) console.log(`CAST ${c.name} [${c.id}]: ${c.blurb} | memorial: ${c.memorial}${c.canTurn ? ` | turnLine: ${c.turnLine}` : ""}`);
for (const f of ep.factions) console.log(`CLAN ${f.name} [${f.id}] leader ${f.leader?.name ?? "-"}: ${f.leader?.blurb ?? ""}`);
for (const card of [...[...ep.beats].sort((a, b) => a.turn - b.turn), ...ep.pool]) {
  const where = "turn" in card ? `T${card.turn}` : `pool w${(card as { weight: number }).weight}`;
  console.log(`\n[${card.id}] ${where} ${card.speaker}${card.speakerCompanion ? "/" + card.speakerCompanion : ""} ${"conditions" in card && card.conditions ? fx({ if: card.conditions }) : ""}\n  ${card.text}\n  PLAIN: ${card.plain ?? "-"}`);
  for (const ch of card.choices)
    console.log(`  - ${ch.historical ? "(H) " : ""}${ch.label} → ${ch.after ?? ""} ${process.argv.includes("--fx") ? fx(ch.effects) : ""}`);
}
console.log("");
for (const e of ep.endings) console.log(`END ${e.id} (${e.bonus}) ${e.conditions ? fx(e.conditions) : ""}: ${e.title}. ${e.text}`);
