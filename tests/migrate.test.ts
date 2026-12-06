import { describe, expect, it } from "vitest";
import { BACKUP_APP, BACKUP_FORMAT, type KV } from "../game/backup";
import {
  BRIDGE_URL,
  IMPORT_FLAG_KEY,
  MSG_PAYLOAD,
  bridgeHandoffUrl,
  bridgeRedirectUrl,
  isBackupLike,
  isCanonicalHost,
  mergeIncomingBackups,
  parseMigratePayload,
  shouldSkipBridgeRedirect,
  stripMigrateParams,
} from "../game/migrate";

function memKV(init: Record<string, string> = {}): KV & { map: Map<string, string> } {
  const map = new Map(Object.entries(init));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("canonical host + redirect gates", () => {
  it("only clanfall.cc hosts are canonical", () => {
    expect(isCanonicalHost("clanfall.cc")).toBe(true);
    expect(isCanonicalHost("www.clanfall.cc")).toBe(true);
    expect(isCanonicalHost("blazzer.github.io")).toBe(false);
    expect(isCanonicalHost("localhost")).toBe(false);
  });

  it("skips bridge redirect for new/fromBridge/import", () => {
    expect(shouldSkipBridgeRedirect("?new=1")).toBe(true);
    expect(shouldSkipBridgeRedirect("?fromBridge=1")).toBe(true);
    expect(shouldSkipBridgeRedirect("")).toBe(false);
  });

  it("builds a handoff URL for the manual leftover check", () => {
    expect(bridgeHandoffUrl("https://clanfall.cc")).toBe(
      `${BRIDGE_URL}?return=${encodeURIComponent("https://clanfall.cc/")}`,
    );
  });

  it("redirects empty clanfall.cc roster to the bridge with return", () => {
    const url = bridgeRedirectUrl({
      hostname: "clanfall.cc",
      search: "",
      playerCount: 0,
      importDone: false,
      returnOrigin: "https://clanfall.cc",
    });
    expect(url).toBe(bridgeHandoffUrl("https://clanfall.cc"));
  });

  it("does not redirect github.io, non-empty, done, or skip flags", () => {
    const base = {
      search: "",
      playerCount: 0,
      importDone: false,
      returnOrigin: "https://clanfall.cc",
    };
    expect(bridgeRedirectUrl({ ...base, hostname: "blazzer.github.io" })).toBeNull();
    expect(bridgeRedirectUrl({ ...base, hostname: "clanfall.cc", playerCount: 1 })).toBeNull();
    expect(bridgeRedirectUrl({ ...base, hostname: "clanfall.cc", importDone: true })).toBeNull();
    expect(bridgeRedirectUrl({ ...base, hostname: "clanfall.cc", search: "?new=1" })).toBeNull();
  });
});

describe("payload parse + merge", () => {
  const backup = {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    exportedAt: "2026-12-06T00:00:00.000Z",
    player: "ANNA",
    data: { "best:a": JSON.stringify({ bestScore: 10 }) },
  } as const;

  it("accepts a well-formed payload and drops junk", () => {
    expect(parseMigratePayload({ type: MSG_PAYLOAD, players: [backup, { no: 1 }] })).toEqual([backup]);
    expect(parseMigratePayload({ type: "other", players: [backup] })).toBeNull();
    expect(isBackupLike(backup)).toBe(true);
  });

  it("merges into empty local storage", () => {
    const kv = memKV();
    const added: string[] = [];
    const r = mergeIncomingBackups(kv, [backup], (n) => void added.push(n), (s) => s.toUpperCase());
    expect(r.players).toEqual(["ANNA"]);
    expect(added).toContain("ANNA");
    expect(kv.getItem("clanfall:v2:p:ANNA:best:a")).toContain("10");
  });

  it("stripMigrateParams removes handoff query keys", () => {
    expect(stripMigrateParams("https://clanfall.cc/?fromBridge=1&x=1")).toBe("/?x=1");
  });

  it("import flag key is under the clanfall prefix", () => {
    expect(IMPORT_FLAG_KEY.startsWith("clanfall:v2:")).toBe(true);
  });
});
