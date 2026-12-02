import { z } from "zod";
import type { Species } from "../engine";

/** Manifest written by tools/art/artkit.py `process`. Unknown keys are ignored. */
const Str = z.record(z.string(), z.string());
export const ManifestSchema = z.object({
  episodeId: z.string(),
  review: z.object({ status: z.string() }).partial().optional(),
  assets: z
    .object({
      endings: Str.optional(),
      collapse: Str.optional(),
      roles: Str.optional(),
      leaders: Str.optional(),
      leaderLooks: Str.optional(),
      keyArt: z.string().optional(),
      den: z.string().optional(),
      portraits: z
        .record(
          z.string(),
          z.object({
            alive: z.string().optional(),
            fallen: z.string().optional(),
            turned: z.string().optional(),
          }),
        )
        .optional(),
    })
    .partial(),
});
export type Manifest = z.infer<typeof ManifestSchema>;
export type Status = "alive" | "fallen" | "turned";

export type Art = { episode: Manifest | null; shared: Manifest | null; base: string; episodeId?: string };

/** Approved manifests always load. Drafts load only in dev so Stan can see art before approving. */
export function usableManifest(raw: unknown, allowDraft: boolean): Manifest | null {
  const parsed = ManifestSchema.safeParse(raw);
  if (!parsed.success) return null;
  const status = parsed.data.review?.status;
  if (status === "approved" || (allowDraft && status !== "rejected")) return parsed.data;
  return null;
}

export const EMPTY_ART: Art = { episode: null, shared: null, base: "" };

function url(art: Art, m: Manifest | null, id: string, file?: string): string | null {
  return m && file ? `${art.base}art/${id}/${file}` : null;
}
const ep = (a: Art, file?: string) => url(a, a.episode, a.episode?.episodeId ?? "", file);
const sh = (a: Art, file?: string) => url(a, a.shared, "shared", file);

export function keyArtUrl(a: Art): string | null {
  return ep(a, a.episode?.assets.keyArt);
}
export function denUrl(a: Art): string | null {
  return ep(a, a.episode?.assets.den);
}

const OUTDOOR_SPEAKERS = new Set(["scout", "envoy", "warrior"]);

/** Reuse existing den or key art by speaker. Never uses ending or collapse art mid-run. */
export function playSceneUrl(a: Art, speaker?: string): string | null {
  const outdoor = Boolean(speaker && OUTDOOR_SPEAKERS.has(speaker));
  if (outdoor) return keyArtUrl(a) ?? denUrl(a);
  return denUrl(a) ?? keyArtUrl(a);
}
/** Ending scene by id; collapse endings use the shared scene for the meter. */
export function endingUrl(a: Art, endingId: string, collapseMeter?: string): string | null {
  const own = ep(a, a.episode?.assets.endings?.[endingId]);
  if (own) return own;
  return collapseMeter ? sh(a, a.shared?.assets.collapse?.[collapseMeter]) : null;
}

export type EndingArtRef = {
  id: string;
  collapseMeter?: string;
  leaderFalls?: boolean;
};

/** Same picture the end screen uses: the ending's own art, shared collapse art, or a sibling of the same kind. */
export function resolveEndingUrl(a: Art, ending: EndingArtRef, siblings: EndingArtRef[] = []): string | null {
  const own = endingUrl(a, ending.id, ending.collapseMeter);
  if (own) return own;
  if (ending.leaderFalls) {
    for (const other of siblings) {
      if (!other.leaderFalls || other.id === ending.id) continue;
      const u = endingUrl(a, other.id);
      if (u) return u;
    }
  }
  return null;
}
/**
 * Player-made pictures (the art studio) replace generated portraits. The game installs a lookup that answers for the
 * current profile: (story id, character key) to an image URL, or null to keep the generated art.
 */
let override: ((episodeId: string, charKey: string) => string | null) | null = null;
export function setArtOverride(fn: typeof override): void {
  override = fn;
}
const custom = (a: Art, charKey: string): string | null => {
  const id = a.episodeId ?? a.episode?.episodeId;
  return override && id ? override(id, charKey) : null;
};

/** Runs a lookup with player pictures switched off, to get the built-in (generated) art of a character. */
export function withoutOverride<T>(fn: () => T): T {
  const saved = override;
  override = null;
  try {
    return fn();
  } finally {
    override = saved;
  }
}

/** Companion portrait. A missing variant falls back to `alive` (CSS tints fallen/turned). */
export function companionUrl(a: Art, id: string, status: Status = "alive"): string | null {
  const p = a.episode?.assets.portraits?.[id];
  return custom(a, `companion:${id}`) ?? ep(a, p?.[status] ?? p?.alive);
}
export function leaderUrl(a: Art, factionId: string): string | null {
  return custom(a, `leader:${factionId}`) ?? ep(a, a.episode?.assets.leaders?.[factionId]);
}
/** Every shared collapse scene, for use as a quiet page background. */
export function collapseUrls(a: Art): string[] {
  const c = a.shared?.assets.collapse;
  return c ? Object.values(c).map((f) => sh(a, f)!).filter(Boolean) : [];
}
export function roleUrl(a: Art, role: string, _species: Species = "cat"): string | null {
  return sh(a, a.shared?.assets.roles?.[role]);
}
/** The player's own leader look: a stable pick from the six shared looks. */
export function playerLookUrl(a: Art, seed: string): string | null {
  const mine = custom(a, "you");
  if (mine) return mine;
  const looks = a.shared?.assets.leaderLooks;
  if (!looks) return null;
  const keys = Object.keys(looks).sort();
  if (keys.length === 0) return null;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return sh(a, looks[keys[(h >>> 0) % keys.length]!]);
}

async function fetchManifest(base: string, id: string, allowDraft: boolean): Promise<Manifest | null> {
  try {
    const r = await fetch(`${base}art/${id}/manifest.json`, { cache: "no-cache" } as object);
    if (!r.ok) return null;
    return usableManifest(await r.json(), allowDraft);
  } catch {
    return null; // never fail on missing art
  }
}

const cache = new Map<string, Promise<Art>>();
export function loadArt(episodeId: string): Promise<Art> {
  let p = cache.get(episodeId);
  if (!p) {
    const env = (import.meta as unknown as { env?: { BASE_URL?: string; DEV?: boolean } }).env;
    const base = env?.BASE_URL ?? "./";
    const dev =
      Boolean(env?.DEV) ||
      new URLSearchParams((globalThis as { location?: { search: string } }).location?.search ?? "").has("draft-art");
    p = Promise.all([fetchManifest(base, episodeId, dev), fetchManifest(base, "shared", dev)]).then(
      ([episode, shared]) => ({ episode, shared, base, episodeId }),
    );
    cache.set(episodeId, p);
  }
  return p;
}
