// The page takes colour as you play: every monster that flies leaves a splat of its own colour.
// Finished splats are baked into one picture, so a full page costs the same to draw as one splat.
const TAU = 6.283;
const POP = 0.26; // seconds a new splat takes to open

function shape(seed) { // small repeatable random numbers
  let t = seed;
  return () => { t = (t * 16807) % 2147483647; return t / 2147483647; };
}
function splat(c, s, scale) {
  const next = shape(s.seed), points = [];
  for (let i = 0; i < 13; i++) {
    const r = s.r * (i % 2 ? 0.68 + next() * 0.16 : 0.86 + next() * 0.34), t = ((i + next() * 0.4) / 13) * TAU;
    points.push([Math.cos(t) * r, Math.sin(t) * r]);
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  c.save();
  c.translate(s.x, s.y);
  c.scale(scale, scale);
  c.fillStyle = s.color;
  c.beginPath();
  c.moveTo(...mid(points.at(-1), points[0]));
  points.forEach((p, i) => c.quadraticCurveTo(...p, ...mid(p, points[(i + 1) % points.length])));
  c.fill();
  for (let i = 0; i < 6; i++) { // loose drops, most of them where it was thrown
    const t = s.dir === null ? next() * TAU : s.dir + (next() - 0.5) * 1.5, d = s.r * (1.15 + next() * 0.75), r = s.r * (0.05 + next() * 0.11);
    c.moveTo(Math.cos(t) * d + r, Math.sin(t) * d);
    c.arc(Math.cos(t) * d, Math.sin(t) * d, r, 0, TAU);
  }
  c.fill();
  c.clip(); // depth: a darker lower edge and a wet shine on top
  c.lineWidth = s.r * 0.24;
  c.strokeStyle = "#2b243038";
  c.beginPath();
  c.arc(-s.r * 0.08, -s.r * 0.12, s.r * 0.98, 0.1, 2.2);
  c.stroke();
  c.lineCap = "round";
  c.lineWidth = s.r * 0.1;
  c.strokeStyle = "#ffffff8c";
  c.beginPath();
  c.arc(0, 0, s.r * 0.56, 3.6, 4.5);
  c.stroke();
  c.restore();
}

export function createPaint() {
  const page = document.createElement("canvas"), c = page.getContext("2d");
  let done = [], wet = [], fade = 0, W = 0, H = 0;
  // Splats are kept in parts of the page, so they survive a change of its size.
  const placed = (s) => ({ ...s, x: s.x * W, y: s.y * H, r: s.r * Math.min(W, H) });
  return {
    resize(w, h, dpr) {
      W = w; H = h;
      page.width = Math.round(w * dpr);
      page.height = Math.round(h * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const s of done) splat(c, placed(s), 1);
    },
    add(x, y, r, color, dir = null) {
      wet.push({ x: x / W, y: y / H, r: r / Math.min(W, H), color, dir, seed: 1 + Math.floor(Math.random() * 1e6), t: 0 });
    },
    clear() { wet = []; fade = done.length ? 1 : 0; },
    step(dt) {
      if (fade > 0) {
        fade -= dt / 0.3;
        if (fade > 0) return;
        done = [];
        c.clearRect(0, 0, W, H);
      }
      for (const s of wet) {
        s.t += dt / POP;
        if (s.t >= 1) { splat(c, placed(s), 1); done.push(s); }
      }
      wet = wet.filter((s) => s.t < 1);
    },
    draw(ctx) {
      if (!done.length && !wet.length) return;
      ctx.globalAlpha = fade > 0 ? fade : 1;
      ctx.drawImage(page, 0, 0, W, H);
      ctx.globalAlpha = 1;
      if (fade <= 0) for (const s of wet) { const u = 1 - s.t; splat(ctx, placed(s), 1 - u * u * u + Math.sin(s.t * 3.14) * 0.16); }
    },
  };
}
