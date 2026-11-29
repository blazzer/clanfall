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
  loadBest,
  loadPrefs,
  loadSave,
  normalizePlayerName,
  saveBest,
  savePrefs,
  setCurrentPlayer,
  writeSave,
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
    savePrefs({ difficulty: "easy", hints: true });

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
