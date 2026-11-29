import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

type Topic = {
  id: string;
  articles: string[];
};

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function groundTopic(topicId: string): Promise<string[]> {
  const topics = JSON.parse(
    readFileSync(join(ROOT, "pipeline/topics.json"), "utf8"),
  ) as Topic[];
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) throw new Error(`Unknown topic ${topicId}`);

  const outDir = join(ROOT, "pipeline/grounding", topicId);
  mkdirSync(outDir, { recursive: true });
  const written: string[] = [];

  for (const article of topic.articles) {
    const wikiTitle = article.replace(/ /g, "_");
    // MediaWiki action API plain extracts (REST /page/plain is flaky for some titles)
    const api =
      "https://en.wikipedia.org/w/api.php?" +
      new URLSearchParams({
        action: "query",
        prop: "extracts",
        explaintext: "1",
        redirects: "1",
        format: "json",
        titles: wikiTitle,
      }).toString();
    const res = await fetch(api, {
      headers: { "Api-User-Agent": "ClanfallGround/0.1 (educational; local pipeline)" },
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${article}: ${res.status} ${res.statusText}`);
    }
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { extract?: string; title?: string; missing?: boolean }> };
    };
    const pages = data.query?.pages ?? {};
    const page = Object.values(pages)[0];
    if (!page || page.missing || !page.extract) {
      throw new Error(`No extract for ${article}`);
    }
    const text = `# ${page.title ?? article}\n\n${page.extract}`;
    const file = join(outDir, `${slugify(article)}.txt`);
    writeFileSync(file, text);
    written.push(file);
    console.log(`Wrote ${file} (${text.length} chars)`);
  }
  return written;
}

const thisFile = fileURLToPath(import.meta.url);
const invoked = process.argv[1] ? join(process.argv[1]) : "";
if (invoked && (invoked === thisFile || basename(invoked).startsWith("ground"))) {
  const id = process.argv[2];
  if (!id) {
    console.error("Usage: npm run ground -- <topic-id>");
    process.exit(2);
  }
  groundTopic(id)
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

export function groundingExists(topicId: string): boolean {
  return existsSync(join(ROOT, "pipeline/grounding", topicId));
}
