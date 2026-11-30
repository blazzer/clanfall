import type { ServerResponse } from "node:http";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { normalizeViteBase } from "./vite-base";

const artRoot = resolve("art");

function manifestPath(id: string): string {
  return join(artRoot, id, "out", "manifest.json");
}

/** Production ships only human-approved art; draft placeholders stay in the source tree for dev. */
function artIsShippable(id: string): boolean {
  const p = manifestPath(id);
  if (!existsSync(p)) return false;
  try {
    const raw = JSON.parse(readFileSync(p, "utf8")) as { review?: { status?: string } };
    return raw.review?.status === "approved";
  } catch {
    return false;
  }
}

function outDirs(shippableOnly: boolean) {
  const ids = existsSync(artRoot)
    ? readdirSync(artRoot).filter((id) => existsSync(manifestPath(id)))
    : [];
  return shippableOnly ? ids.filter(artIsShippable) : ids;
}

/** Serves art/<id>/out/* at /art/<id>/* in dev; copies approved art into dist/art on build. */
function artPlugin(): Plugin {
  const serve = (req: { url?: string }, res: ServerResponse, next: () => void) => {
    const m = /^\/art\/([a-z0-9-]+)\/([A-Za-z0-9._-]+)(?:\?.*)?$/.exec(req.url ?? "");
    const file = m ? join(artRoot, m[1]!, "out", m[2]!) : null;
    if (!file || !existsSync(file)) return next();
    res.setHeader("Content-Type", file.endsWith(".json") ? "application/json" : "image/png");
    res.setHeader("Cache-Control", "no-cache");
    res.end(readFileSync(file));
  };
  return {
    name: "clanfall-art",
    configureServer: (s) => void s.middlewares.use(serve),
    closeBundle() {
      for (const id of outDirs(true)) {
        const dst = join(resolve("dist"), "art", id);
        mkdirSync(dst, { recursive: true });
        for (const f of readdirSync(join(artRoot, id, "out"))) {
          if (f === "manifest.json" || f.endsWith(".png")) cpSync(join(artRoot, id, "out", f), join(dst, f));
        }
      }
    },
  };
}

export default defineConfig({
  root: ".",
  base: normalizeViteBase(process.env.VITE_BASE),
  publicDir: "public",
  plugins: [artPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
