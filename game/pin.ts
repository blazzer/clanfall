/**
 * Optional 4-digit PIN per profile, so a sibling cannot open or delete someone else's profile.
 *
 * DELIBERATELY NOT ENCRYPTED. The PIN is stored as plain text under `clanfall:v2:p:<NAME>:pin` in localStorage on
 * purpose: this is a lock against siblings, not security, and a parent must be able to look it up when a kid forgets it
 * (browser DevTools → Application → Local Storage, or run in the console:
 *   localStorage.getItem("clanfall:v2:p:NAME:pin")
 * ). See docs/profile-pin.md. The PIN is also left out of backup files, so a restored profile asks to set a new one.
 */
export const PIN_LENGTH = 4;

export type PinKV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const key = (name: string) => `clanfall:v2:p:${name}:pin`;

export const isValidPin = (s: string): boolean => /^[0-9]{4}$/.test(s);

/** The stored PIN, or null when none is set (or the stored value is not a valid PIN). */
export function getPin(kv: PinKV, name: string): string | null {
  try {
    const v = kv.getItem(key(name));
    return v !== null && isValidPin(v) ? v : null;
  } catch {
    return null;
  }
}

export function setPin(kv: PinKV, name: string, pin: string): boolean {
  if (!isValidPin(pin)) return false;
  try {
    kv.setItem(key(name), pin);
    return true;
  } catch {
    return false;
  }
}

export function clearPin(kv: PinKV, name: string): void {
  try {
    kv.removeItem(key(name));
  } catch {
    /* ignore */
  }
}

export function checkPin(kv: PinKV, name: string, attempt: string): boolean {
  const p = getPin(kv, name);
  return p !== null && p === attempt;
}
