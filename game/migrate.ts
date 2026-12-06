/**
 * One-time handoff from blazzer.github.io (old saves) to clanfall.cc.
 * Empty clanfall.cc visits redirect to the sibling Pages bridge; the bridge opens
 * clanfall.cc and postMessages Backup[] (first-party storage — not an iframe).
 */

import {
  BACKUP_APP,
  BACKUP_FORMAT,
  mergeBackup,
  type Backup,
  type KV,
  type MergeReport,
} from "./backup";

export const BRIDGE_URL = "https://blazzer.github.io/clanfall-bridge/";
export const IMPORT_FLAG_KEY = "clanfall:v2:importFromGhPages";
export const MSG_READY = "clanfall-migrate-ready";
export const MSG_PAYLOAD = "clanfall-migrate-payload";

const CANONICAL_HOSTS = new Set(["clanfall.cc", "www.clanfall.cc"]);
const BRIDGE_ORIGIN = "https://blazzer.github.io";

export type MigrateImportResult = {
  players: string[];
  reports: Record<string, MergeReport>;
};

export function isCanonicalHost(hostname: string): boolean {
  return CANONICAL_HOSTS.has(hostname);
}

export function importAlreadyHandled(kv: KV): boolean {
  return kv.getItem(IMPORT_FLAG_KEY) !== null;
}

export function markImportHandled(kv: KV, how: "imported" | "skipped", now = new Date()): void {
  kv.setItem(IMPORT_FLAG_KEY, JSON.stringify({ how, at: now.toISOString() }));
}

/** Query flags that must not bounce an empty roster back to the bridge. */
export function shouldSkipBridgeRedirect(search: string): boolean {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return q.has("new") || q.has("fromBridge") || q.has("import");
}

/** Manual or auto handoff URL to the github.io bridge (return must be a clanfall.cc origin). */
export function bridgeHandoffUrl(returnOrigin: string): string {
  const u = new URL(BRIDGE_URL);
  u.searchParams.set("return", returnOrigin.endsWith("/") ? returnOrigin : returnOrigin + "/");
  return u.toString();
}

/**
 * On clanfall.cc with no local players and no prior import decision, send the browser
 * to the github.io bridge (same origin as old saves). Returns the URL to assign, or null.
 */
export function bridgeRedirectUrl(opts: {
  hostname: string;
  search: string;
  playerCount: number;
  importDone: boolean;
  returnOrigin: string;
}): string | null {
  if (!isCanonicalHost(opts.hostname)) return null;
  if (opts.importDone || opts.playerCount > 0 || shouldSkipBridgeRedirect(opts.search)) return null;
  return bridgeHandoffUrl(opts.returnOrigin);
}

export function isBackupLike(v: unknown): v is Backup {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return (
    o.app === BACKUP_APP &&
    o.format === BACKUP_FORMAT &&
    typeof o.player === "string" &&
    typeof o.data === "object" &&
    o.data !== null &&
    !Array.isArray(o.data)
  );
}

export function parseMigratePayload(data: unknown): Backup[] | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;
  if (o.type !== MSG_PAYLOAD || !Array.isArray(o.players)) return null;
  const out: Backup[] = [];
  for (const p of o.players) {
    if (isBackupLike(p)) out.push(p);
  }
  return out;
}

export function mergeIncomingBackups(
  kv: KV,
  backups: Backup[],
  addPlayer: (name: string) => void,
  normalizeName: (raw: string) => string | null,
): MigrateImportResult {
  const reports: Record<string, MergeReport> = {};
  const players: string[] = [];
  for (const b of backups) {
    const name = normalizeName(b.player);
    if (!name) continue;
    reports[name] = mergeBackup(kv, name, { ...b, player: name }, addPlayer);
    players.push(name);
  }
  return { players, reports };
}

/** True when this page was opened by the bridge to receive a payload. */
export function isFromBridge(search: string): boolean {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return q.has("fromBridge");
}

export function stripMigrateParams(url: string): string {
  const u = new URL(url);
  u.searchParams.delete("fromBridge");
  u.searchParams.delete("import");
  u.searchParams.delete("new");
  u.searchParams.delete("migrate");
  return u.pathname + u.search + u.hash;
}

export function bridgeOriginAllowed(origin: string): boolean {
  return origin === BRIDGE_ORIGIN;
}

export function canonicalOriginAllowed(origin: string): boolean {
  try {
    const h = new URL(origin).hostname;
    return isCanonicalHost(h);
  } catch {
    return false;
  }
}
