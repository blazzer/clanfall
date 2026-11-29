import type { Species } from "../../engine";
import {
  BODY,
  CAT_HEAD,
  DOG_HEAD,
  ROLE_MARK,
  TAIL_CAT,
  TAIL_DOG,
  type Mask,
  type Role,
} from "./masks";

export type Palette = {
  outline: string;
  fill: string;
  accent: string;
  eye: string;
  belly: string;
};

const PELTS: Palette[] = [
  { outline: "#121219", fill: "#d08a3e", accent: "#9c5f24", eye: "#3e8fb0", belly: "#eadbc0" },
  { outline: "#121219", fill: "#8c8c94", accent: "#5e5e66", eye: "#f2a541", belly: "#e8e3c8" },
  { outline: "#121219", fill: "#2a2a30", accent: "#45454e", eye: "#c4502b", belly: "#6b6e78" },
  { outline: "#121219", fill: "#7b5a3c", accent: "#553d27", eye: "#4e7a3a", belly: "#eadbc0" },
  { outline: "#121219", fill: "#3e8fb0", accent: "#1f3b5c", eye: "#f2a541", belly: "#e8e3c8" },
  { outline: "#121219", fill: "#7a5ba6", accent: "#4a356e", eye: "#e8e3c8", belly: "#c4b3e0" },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function paletteFor(factionId: string, role: Role): Palette {
  const i = hash(factionId + ":" + role) % PELTS.length;
  return PELTS[i]!;
}

function blit(ctx: CanvasRenderingContext2D, mask: Mask, pal: Palette, ox: number, oy: number) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const v = mask[y]![x]!;
      if (!v) continue;
      let color = pal.fill;
      if (v === 1) color = pal.outline;
      else if (v === 3) color = pal.accent;
      else if (v === 4) color = pal.eye;
      else if (v === 5) color = pal.belly;
      ctx.fillStyle = color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

export function drawCreature(
  canvas: HTMLCanvasElement,
  species: Species,
  role: Role,
  factionId: string,
  scale = 6,
): void {
  const pal = paletteFor(factionId, role);
  const w = 16 * scale;
  const h = 16 * scale;
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.imageRendering = "pixelated";
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  // Draw at 16×16 into offscreen then scale
  const off = document.createElement("canvas");
  off.width = 16;
  off.height = 16;
  const octx = off.getContext("2d")!;
  const head = species === "cat" ? CAT_HEAD : DOG_HEAD;
  const tail = species === "cat" ? TAIL_CAT : TAIL_DOG;
  blit(octx, BODY, pal, 0, 0);
  blit(octx, tail, pal, 0, 0);
  blit(octx, head, pal, 0, 0);

  const marks = ROLE_MARK[role];
  if (marks.scar) {
    octx.fillStyle = "#e8e3c8";
    octx.fillRect(6, 5, 3, 1);
  }
  if (marks.herb) {
    octx.fillStyle = "#5fa04a";
    octx.fillRect(10, 10, 2, 2);
  }
  if (role === "kit") {
    // oversized eyes already; soft outline tint
  }
  if (role === "elder") {
    octx.fillStyle = "#f2efe6";
    octx.fillRect(4, 8, 2, 1);
    octx.fillRect(10, 8, 2, 1);
  }
  if (role === "envoy") {
    octx.fillStyle = "#7a5ba6";
    octx.fillRect(7, 3, 2, 2);
  }
  if (role === "deputy") {
    octx.fillStyle = "#3e8fb0";
    octx.fillRect(3, 9, 2, 2);
  }

  ctx.drawImage(off, 0, 0, w, h);
}
