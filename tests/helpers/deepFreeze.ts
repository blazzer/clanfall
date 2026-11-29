/** Recursively freeze an object graph for purity tests. */
export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Object.isFrozen(value)) return value;
  for (const key of Object.keys(value as object).sort()) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    deepFreeze((value as any)[key]);
  }
  return Object.freeze(value);
}
