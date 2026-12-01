import { describe, expect, it } from "vitest";
import { checkPin, clearPin, getPin, isValidPin, setPin } from "../game/pin";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe("pin", () => {
  it("accepts exactly 4 digits", () => {
    expect(["1234", "0000"].every(isValidPin)).toBe(true);
    expect(["123", "12345", "12a4", "", " 123"].some(isValidPin)).toBe(false);
  });
  it("sets, checks and clears, stored as plain text under a findable key", () => {
    const kv = mem();
    expect(getPin(kv, "ANNA")).toBeNull();
    expect(setPin(kv, "ANNA", "4821")).toBe(true);
    expect(kv.m.get("clanfall:v2:p:ANNA:pin")).toBe("4821");
    expect(checkPin(kv, "ANNA", "4821")).toBe(true);
    expect(checkPin(kv, "ANNA", "1111")).toBe(false);
    expect(checkPin(kv, "BOB", "4821")).toBe(false);
    clearPin(kv, "ANNA");
    expect(getPin(kv, "ANNA")).toBeNull();
  });
  it("rejects an invalid PIN and ignores a corrupt stored one", () => {
    const kv = mem();
    expect(setPin(kv, "ANNA", "12")).toBe(false);
    kv.setItem("clanfall:v2:p:ANNA:pin", "oops");
    expect(getPin(kv, "ANNA")).toBeNull();
  });
});

import { buildBackup } from "../game/backup";
describe("backup", () => {
  it("never includes the PIN", () => {
    const store: Record<string, string> = { "clanfall:v2:p:ANNA:pin": "4821", "clanfall:v2:p:ANNA:collection": "{}" };
    const kv = { get length() { return Object.keys(store).length; }, key: (i: number) => Object.keys(store)[i] ?? null, getItem: (k: string) => store[k] ?? null, setItem: () => {} };
    expect(Object.keys(buildBackup(kv, "ANNA").data)).toEqual(["collection"]);
  });
});
