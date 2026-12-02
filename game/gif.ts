/**
 * Minimal GIF writer for imported pictures: median-cut palette (up to 256 colours, one reserved for transparency) and a
 * single-frame GIF89a with LZW. Pure (no DOM), no dependencies.
 */

export type Quantized = { palette: number[][]; indices: Uint8Array; transparentIndex: number; colors: number };

/** Median cut over the opaque pixels. `maxColors` includes the transparent slot when the picture has any transparency. */
export function quantize(rgba: ArrayLike<number>, w: number, h: number, maxColors: number): Quantized {
  const n = w * h;
  let hasAlpha = false;
  const opaque: number[] = [];
  for (let p = 0; p < n; p++) {
    if (rgba[p * 4 + 3]! < 128) hasAlpha = true;
    else opaque.push(p);
  }
  const want = Math.max(2, Math.min(256, maxColors)) - (hasAlpha ? 1 : 0);
  // Colour histogram on 5 bits per channel keeps this fast and deterministic.
  const hist = new Map<number, { c: number; r: number; g: number; b: number }>();
  for (const p of opaque) {
    const r = rgba[p * 4]!;
    const g = rgba[p * 4 + 1]!;
    const b = rgba[p * 4 + 2]!;
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const e = hist.get(k);
    if (e) {
      e.c++;
      e.r += r;
      e.g += g;
      e.b += b;
    } else hist.set(k, { c: 1, r, g, b });
  }
  type Box = { items: { c: number; r: number; g: number; b: number }[] };
  const items = [...hist.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const boxes: Box[] = items.length ? [{ items }] : [];
  const avg = (i: Box["items"][number]): [number, number, number] => [i.r / i.c, i.g / i.c, i.b / i.c];
  const range = (bx: Box) => {
    const lo = [255, 255, 255];
    const hi = [0, 0, 0];
    for (const i of bx.items) {
      const v = avg(i);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k]!, v[k]!);
        hi[k] = Math.max(hi[k]!, v[k]!);
      }
    }
    const spans = [hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!];
    const ch = spans[0]! >= spans[1]! && spans[0]! >= spans[2]! ? 0 : spans[1]! >= spans[2]! ? 1 : 2;
    return { ch, span: spans[ch]! };
  };
  while (boxes.length < want) {
    let bi = -1;
    let best = -1;
    boxes.forEach((bx, i) => {
      if (bx.items.length < 2) return;
      const s = range(bx).span * Math.log2(1 + bx.items.reduce((t, x) => t + x.c, 0));
      if (s > best) {
        best = s;
        bi = i;
      }
    });
    if (bi < 0) break;
    const bx = boxes[bi]!;
    const { ch } = range(bx);
    const sorted = [...bx.items].sort((a, b) => avg(a)[ch]! - avg(b)[ch]!);
    const total = sorted.reduce((t, x) => t + x.c, 0);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += sorted[i]!.c;
      cut = i + 1;
      if (acc >= total / 2) break;
    }
    boxes.splice(bi, 1, { items: sorted.slice(0, cut) }, { items: sorted.slice(cut) });
  }
  const palette: number[][] = boxes.map((bx) => {
    let c = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    for (const i of bx.items) {
      c += i.c;
      r += i.r;
      g += i.g;
      b += i.b;
    }
    return [Math.round(r / c), Math.round(g / c), Math.round(b / c)];
  });
  let transparentIndex = -1;
  if (hasAlpha) {
    transparentIndex = palette.length;
    palette.push([0, 0, 0]);
  }
  if (!palette.length) palette.push([0, 0, 0]);
  // Map each colour bucket to its nearest palette entry (cached), then each pixel through its bucket.
  const cache = new Map<number, number>();
  const real = hasAlpha ? palette.length - 1 : palette.length;
  const indices = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (rgba[p * 4 + 3]! < 128) {
      indices[p] = transparentIndex;
      continue;
    }
    const r = rgba[p * 4]!;
    const g = rgba[p * 4 + 1]!;
    const b = rgba[p * 4 + 2]!;
    const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let idx = cache.get(k);
    if (idx === undefined) {
      let bd = Infinity;
      idx = 0;
      for (let i = 0; i < real; i++) {
        const c = palette[i]!;
        const d = (c[0]! - r) ** 2 + (c[1]! - g) ** 2 + (c[2]! - b) ** 2;
        if (d < bd) {
          bd = d;
          idx = i;
        }
      }
      cache.set(k, idx);
    }
    indices[p] = idx;
  }
  return { palette, indices, transparentIndex, colors: palette.length };
}

function lzw(indices: Uint8Array, minCode: number): number[] {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  const out: number[] = [];
  let cur = 0;
  let bits = 0;
  let size = minCode + 1;
  const emit = (code: number) => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(cur & 255);
      cur >>>= 8;
      bits -= 8;
    }
  };
  let dict = new Map<number, number>();
  let next = eoi + 1;
  emit(clear);
  let prefix = indices[0]!;
  for (let i = 1; i < indices.length; i++) {
    const c = indices[i]!;
    const key = (prefix << 8) | c;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    emit(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(clear);
      dict = new Map();
      next = eoi + 1;
      size = minCode + 1;
    }
    prefix = c;
  }
  emit(prefix);
  emit(eoi);
  if (bits > 0) out.push(cur & 255);
  return out;
}

/** Encodes an indexed picture as a single-frame GIF89a. */
export function encodeGif(q: Quantized, w: number, h: number): Uint8Array<ArrayBuffer> {
  let depth = 1;
  while (1 << depth < q.palette.length) depth++;
  const minCode = Math.max(2, depth);
  const bytes: number[] = [];
  const push = (...b: number[]) => bytes.push(...b);
  const le = (v: number) => push(v & 255, (v >> 8) & 255);
  for (const ch of "GIF89a") push(ch.charCodeAt(0));
  le(w);
  le(h);
  push(0x80 | 0x70 | (depth - 1), 0, 0);
  for (let i = 0; i < 1 << depth; i++) push(...(q.palette[i] ?? [0, 0, 0]));
  if (q.transparentIndex >= 0) push(0x21, 0xf9, 4, 0x01, 0, 0, q.transparentIndex, 0);
  push(0x2c);
  le(0);
  le(0);
  le(w);
  le(h);
  push(0, minCode);
  const data = lzw(q.indices, minCode);
  for (let i = 0; i < data.length; i += 255) {
    const chunk = data.slice(i, i + 255);
    push(chunk.length, ...chunk);
  }
  push(0, 0x3b);
  return Uint8Array.from(bytes);
}

export function toBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
