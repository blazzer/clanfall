/** Code-drawn Leader's Den background (A2 composition). */
export function drawDen(canvas: HTMLCanvasElement, width: number, height: number): void {
  const scale = Math.max(1, Math.floor(Math.min(width / 160, height / 90)));
  const w = 160 * scale;
  const h = 90 * scale;
  canvas.width = w;
  canvas.height = h;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.objectFit = "cover";
  canvas.style.imageRendering = "pixelated";

  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  // Night sky bands
  const bands = ["#0b1022", "#141c33", "#1f3b5c", "#24345e"];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i]!;
    ctx.fillRect(0, (i * h) / 4, w, h / 4 + 1);
  }

  // Cave walls
  ctx.fillStyle = "#3a3c45";
  ctx.fillRect(0, h * 0.25, w, h * 0.75);
  ctx.fillStyle = "#2a2b32";
  ctx.fillRect(scale * 8, h * 0.3, w - scale * 16, h * 0.55);

  // Cave mouth / night outside
  ctx.fillStyle = "#141c33";
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.28, w * 0.18, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Banner
  ctx.fillStyle = "#4e7a3a";
  ctx.fillRect(w * 0.42, h * 0.36, w * 0.16, h * 0.18);
  ctx.fillStyle = "#3e8fb0";
  ctx.fillRect(w * 0.48, h * 0.42, w * 0.04, h * 0.06);

  // Fire
  const fx = w * 0.28;
  const fy = h * 0.72;
  ctx.fillStyle = "#c4502b";
  ctx.fillRect(fx - 4 * scale, fy, 8 * scale, 3 * scale);
  ctx.fillStyle = "#f2a541";
  ctx.fillRect(fx - 2 * scale, fy - 4 * scale, 4 * scale, 6 * scale);
  ctx.fillStyle = "#ffe08a";
  ctx.fillRect(fx - scale, fy - 6 * scale, 2 * scale, 3 * scale);

  // Moon stone
  ctx.fillStyle = "#e8e3c8";
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.62, 5 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6b6e78";
  ctx.fillRect(w * 0.72, h * 0.66, 12 * scale, 4 * scale);

  // Floor
  ctx.fillStyle = "#5c4630";
  ctx.fillRect(0, h * 0.82, w, h * 0.18);
}
