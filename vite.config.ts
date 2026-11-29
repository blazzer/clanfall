import type { ServerResponse } from "node:http";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

const artRoot = resolve("art");

/** Serves art/<id>/out/* at /art/<id>/* in dev and preview; copies it into dist/art on build. */
function artPlugin(): Plugin {
  const outDirs = () =>
    existsSync(artRoot)
      ? readdirSync(artRoot).filter((id) => existsSync(join(artRoot, id, "out", "manifest.json")))
      : [];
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
    configurePreviewServer: (s) => void s.middlewares.use(serve),
    closeBundle() {
      for (const id of outDirs()) {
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
  base: "./",
  publicDir: "public",
  plugins: [artPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
