/** Authoring aid: print each reveal sentence with its index, to write reveal.citations. */
import { readFileSync } from "node:fs";
import { EpisodeSchema } from "../schema/episode";
import { revealFields } from "../pipeline/guards/citations";
import { sentences } from "../pipeline/guards/text";
const ep = EpisodeSchema.parse(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
for (const f of revealFields(ep)) sentences(f.text).forEach((s, i) => console.log(`${f.path}[${i}] ${s}`));
