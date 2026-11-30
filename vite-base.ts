/** Vite `base` for static hosts. Default `./` works under a GitHub Pages subpath and inside itch.io's iframe. */
export function normalizeViteBase(value: string | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw || raw === "./") return "./";
  return raw.endsWith("/") ? raw : `${raw}/`;
}
