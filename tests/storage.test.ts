import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameState } from "../engine";

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

vi.stubGlobal("localStorage", makeStorage());
vi.stubGlobal("sessionStorage", makeStorage());

const {
  clearSave,
  deletePlayer,
  getCurrentPlayer,
  listPlayers,
  loadAttempts,
  loadBest,
  loadPrefs,
  loadSave,
  normalizeHints,
  normalizePlayerName,
  recordAttempt,
  saveBest,
  savePrefs,
  setCurrentPlayer,
  setForceHints,
  peekForceHints,
  writeSave,
  loadBestFor,
  loadCollection,
  unlockHistoryCards,
  inferredStars,
  foundEndingIdsOf,
} = await import("../game/storage");

function fakeState(seed: number): GameState {
  return {
    seed,
    rng: seed,
    turn: 1,
    meters: { food: 50, unity: 50, strength: 50, honor: 50 },
    relations: {},
    trust: {},
    flags: [],
    usedPoolIds: [],
    pendingDelayed: [],
    deadCompanions: [],
    turnedCompanions: [],
    fallenMemorials: [],
    events: [],
    currentCardId: "c1",
    over: false,
    endingId: null,
    playerSpecies: "cat",
    factionSpecies: { player: "cat" },
    log: [],
    lastAfter: null,
    lastDelayedMessages: [],
    difficulty: "normal",
    rewindSnapshot: null,
  };
}

describe("normalizePlayerName", () => {
  it("uppercases and trims; allows 3–6 A-Z0-9", () => {
    expect(normalizePlayerName(" ab ")).toBeNull();
    expect(normalizePlayerName("abc")).toBe("ABC");
    expect(normalizePlayerName("ab12")).toBe("AB12");
    expect(normalizePlayerName("abcdef")).toBe("ABCDEF");
    expect(normalizePlayerName("abcdefg")).toBeNull();
    expect(normalizePlayerName("ab!")).toBeNull();
  });
});

describe("player-scoped storage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("isolates best/save/prefs between two players on the same episode", () => {
    setCurrentPlayer("ADA");
    saveBest("ep1", { bestScore: 100, beatHistory: true });
    writeSave("ep1", fakeState(1));
    savePrefs({ difficulty: "easy", hints: "on" });

    setCurrentPlayer("BOB");
    expect(loadBest("ep1")).toBeNull();
    expect(loadSave("ep1")).toBeNull();
    expect(loadPrefs().difficulty).toBe("normal");
    saveBest("ep1", { bestScore: 50, beatHistory: false, collapsed: true });
    writeSave("ep1", fakeState(2));

    setCurrentPlayer("ADA");
    expect(loadBest("ep1")?.bestScore).toBe(100);
    expect(loadBest("ep1")?.beatHistory).toBe(true);
    expect(loadSave("ep1")?.seed).toBe(1);
    expect(loadPrefs().difficulty).toBe("easy");

    setCurrentPlayer("BOB");
    expect(loadBest("ep1")?.bestScore).toBe(50);
    expect(loadSave("ep1")?.seed).toBe(2);
  });

  it("deletePlayer removes only that player's keys", () => {
    setCurrentPlayer("ADA");
    saveBest("ep1", { bestScore: 10, beatHistory: false });
    writeSave("ep1", fakeState(1));
    setCurrentPlayer("BOB");
    saveBest("ep1", { bestScore: 20, beatHistory: false });
    writeSave("ep1", fakeState(2));

    deletePlayer("ADA");
    expect(listPlayers()).toEqual(["BOB"]);
    setCurrentPlayer("BOB");
    expect(loadBest("ep1")?.bestScore).toBe(20);
    expect(getCurrentPlayer()).toBe("BOB");
  });

  it("clearSave only clears current player's save", () => {
    setCurrentPlayer("ADA");
    writeSave("ep1", fakeState(1));
    setCurrentPlayer("BOB");
    writeSave("ep1", fakeState(2));
    clearSave("ep1");
    expect(loadSave("ep1")).toBeNull();
    setCurrentPlayer("ADA");
    expect(loadSave("ep1")?.seed).toBe(1);
  });
});

describe("hints prefs and attempts", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("normalizes legacy boolean hints and defaults to auto", () => {
    expect(normalizeHints(true)).toBe("auto");
    expect(normalizeHints(false)).toBe("off");
    expect(normalizeHints("on")).toBe("on");
    expect(normalizeHints(undefined)).toBe("auto");
    setCurrentPlayer("ADA");
    expect(loadPrefs().hints).toBe("auto");
    localStorage.setItem("clanfall:v2:p:ADA:prefs", JSON.stringify({ difficulty: "normal", hints: false }));
    expect(loadPrefs().hints).toBe("off");
  });

  it("counts attempts per episode and isolates force-hints in the session", () => {
    setCurrentPlayer("ADA");
    expect(loadAttempts("ep1")).toBe(0);
    recordAttempt("ep1");
    recordAttempt("ep1");
    recordAttempt("ep2");
    expect(loadAttempts("ep1")).toBe(2);
    expect(loadAttempts("ep2")).toBe(1);
    setForceHints("ep1");
    expect(peekForceHints()).toBe("ep1");
    setForceHints(null);
    expect(peekForceHints()).toBeNull();
    setCurrentPlayer("BOB");
    expect(loadAttempts("ep1")).toBe(0);
  });
});

describe("records and collections", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("merges found endings on a collapse and keeps a prior finish", () => {
    setCurrentPlayer("ADA");
    saveBest("ep1", { bestScore: 180, beatHistory: true, lastEndingId: "quiet-peace", bestStars: 3 });
    saveBest("ep1", { bestScore: 10, beatHistory: false, lastEndingId: "collapse-food", collapsed: true, bestStars: 0 });
    const rec = loadBest("ep1");
    expect(rec?.bestScore).toBe(180);
    expect(rec?.beatHistory).toBe(true);
    expect(rec?.collapsed).toBeUndefined();
    expect(rec?.bestStars).toBe(3);
    expect(foundEndingIdsOf(rec)).toEqual(["quiet-peace"]); // collapse endings are not collected
  });

  it("loadBestFor reads another player's record without switching session", () => {
    setCurrentPlayer("ADA");
    saveBest("ep1", { bestScore: 100, beatHistory: true, lastEndingId: "open-peace" });
    setCurrentPlayer("BOB");
    saveBest("ep1", { bestScore: 40, beatHistory: false, collapsed: true, lastEndingId: "collapse-unity" });
    expect(getCurrentPlayer()).toBe("BOB");
    expect(loadBestFor("ADA", "ep1")?.bestScore).toBe(100);
    expect(inferredStars(loadBestFor("ADA", "ep1"))).toBe(3);
    expect(inferredStars(loadBestFor("BOB", "ep1"))).toBeNull();
    expect(loadBestFor("ADA", "ep1")?.foundEndingIds).toContain("open-peace");
  });

  it("unlocks history cards once per player", () => {
    setCurrentPlayer("ADA");
    expect(unlockHistoryCards(["event:ep1", "faction:ep1:river"])).toEqual([
      "event:ep1",
      "faction:ep1:river",
    ]);
    expect(unlockHistoryCards(["event:ep1", "companion:ep1:wren"])).toEqual(["companion:ep1:wren"]);
    expect(loadCollection().historyCardIds).toEqual([
      "companion:ep1:wren",
      "event:ep1",
      "faction:ep1:river",
    ]);
    setCurrentPlayer("BOB");
    expect(loadCollection().historyCardIds).toEqual([]);
  });

  it("infers three stars from an older beat-history save with no bestStars field", () => {
    expect(inferredStars({ bestScore: 200, beatHistory: true })).toBe(3);
    expect(inferredStars({ bestScore: 120, beatHistory: false })).toBe(2);
    expect(inferredStars({ bestScore: 10, beatHistory: false, collapsed: true })).toBeNull();
    expect(inferredStars(null)).toBeNull();
  });

  it("does not treat a last-turn loss as a 3-star best run, even if the score beats history", () => {
    setCurrentPlayer("CAT");
    saveBest("caesar-4-ides", {
      bestScore: 132,
      beatHistory: true,
      lastEndingId: "attacked-senate",
      bestStars: 0,
    });
    const rec = loadBest("caesar-4-ides");
    expect(rec?.beatHistory).toBe(false);
    expect(rec?.collapsed).toBe(true);
    expect(inferredStars(rec)).toBeNull();

    saveBest("caesar-4-ides", {
      bestScore: 120,
      beatHistory: false,
      lastEndingId: "quiet-dawn",
      bestStars: 2,
    });
    const afterWin = loadBest("caesar-4-ides");
    expect(afterWin?.bestScore).toBe(120);
    expect(afterWin?.beatHistory).toBe(false);
    expect(inferredStars(afterWin)).toBe(2);
  });
});
