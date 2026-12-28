// Everything about ropes that is only looks: the pulley a hanging monster is on, the train, and the rope the player cuts.
const INK = "#2b2430", ROPE = "#d29a55", LIGHT = "#f0cd94";

export function createRopes({ ctx, size, radius, actor, onPage, hand }) {
  // A thick twisted rope through points: ink edge, tan body, light twists that can run along it.
  function rope(points, run = 0) {
    const { unit } = size(), w = Math.max(5, unit * 0.12);
    const path = () => { ctx.beginPath(); ctx.moveTo(...points[0]); points.length === 3 ? ctx.quadraticCurveTo(...points[1], ...points[2]) : ctx.lineTo(...points[1]); };
    for (const [color, width, dash] of [[INK, w + 5, null], [ROPE, w, null], [LIGHT, w * 0.55, [w * 0.7, w * 1.1]]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = -run; }
      path();
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  const middle = (a) => [a.x + a.ox, a.y + a.oy];

  // ---- a monster on a pulley, held by somebody in the pile ----
  function wheel(a) {
    const { unit } = size();
    return [a.x, a.y - unit * 1.15];
  }
  function hanger(a, holder) {
    const { unit, now } = size(), [px, py] = wheel(a), [x, y] = middle(a), [hx, hy] = middle(holder), r = unit * 0.2;
    const side = hx < px ? -1 : 1;
    rope([[x, y - radius(a) * 0.7], [px, py]]);
    rope([[px + side * r, py], [(px + hx) / 2 + side * r, (py + hy) / 2 + Math.sin(now * 1.5) * 3], [hx, hy - radius(holder) * 0.75]]);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, 7);
    ctx.fillStyle = "#8a8276";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, r * 0.3, 0, 7);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  // Drawn over the holder, so it is clear whose hand the rope is in.
  function grip(holder) {
    const { unit } = size(), [x, y] = middle(holder), top = y - radius(holder) * 0.78;
    hand(x - unit * 0.1, top + unit * 0.05, holder.color, unit * 0.13);
    hand(x + unit * 0.1, top - unit * 0.07, holder.color, unit * 0.13);
  }

  // ---- a train: arrows on the rope point at the one who pulls ----
  function train(a, b) {
    const { unit, now } = size(), [ax, ay] = middle(a), [bx, by] = middle(b);
    const d = Math.atan2(ay - by, ax - bx), ra = radius(a) * 0.62, rb = radius(b) * 0.62;
    const from = [bx + Math.cos(d) * rb, by + Math.sin(d) * rb + unit * 0.22], to = [ax - Math.cos(d) * ra, ay - Math.sin(d) * ra + unit * 0.22];
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + unit * (a.fly ? 0 : 0.18)];
    rope([from, mid, to], -now * 26);
    for (const [x, y] of [from, to]) {
      ctx.beginPath();
      ctx.arc(x, y, unit * 0.09, 0, 7);
      ctx.fillStyle = ROPE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.fill();
      ctx.stroke();
    }
    const t = (now * 0.8) % 1, u = 1 - t, s = unit * 0.15;
    const x = u * u * from[0] + 2 * u * t * mid[0] + t * t * to[0], y = u * u * from[1] + 2 * u * t * mid[1] + t * t * to[1];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(d);
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.8, -s);
    ctx.lineTo(-s * 0.8, s);
    ctx.closePath();
    ctx.fillStyle = "#d23f5f";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  // ---- the rope that is cut: the monster is pulled aside and tied up; cut, it swings down on the long rope ----
  function arc(a, to) {
    const { unit } = size(), py = a.y - unit * 1.9;
    // The point both the monster and its target are equally far from.
    const px = (a.x ** 2 - to.x ** 2 + (a.y - py) ** 2 - (to.y - py) ** 2) / (2 * (a.x - to.x));
    const from = Math.atan2(a.y - py, a.x - px), end = Math.atan2(to.y - py, to.x - px);
    return { px, py, r: Math.hypot(a.x - px, a.y - py), from, end };
  }
  const targetOf = (a) => onPage(actor(a.m.swingTarget).m);
  const knot = (a) => { const { unit } = size(); return [a.x + Math.sign(a.x - targetOf(a).x) * unit * 0.95, a.y - unit * 1.5]; };
  function nail(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, size().unit * 0.12, 0, 7);
    ctx.fillStyle = "#8a8276";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fill();
    ctx.stroke();
  }
  function swinger(a) {
    const { unit, now } = size(), way = arc(a, targetOf(a)), [x, y] = middle(a);
    rope([[x, y], [way.px, way.py]]);
    nail(way.px, way.py);
    if (a.swing) return;
    const [kx, ky] = knot(a);
    rope([[x, y - unit * 0.3], [kx, ky]]);
    nail(kx, ky);
    scissors((x + kx) / 2, (y - unit * 0.3 + ky) / 2, unit * 0.27, Math.atan2(ky - y, kx - x) + 1.57, 0.32 + Math.abs(Math.sin(now * 3)) * 0.35);
  }
  // Where it will go: dots along the arc, and an arrow at the target.
  function preview(a) {
    if (a.swing) return;
    const { unit, now } = size(), w = arc(a, targetOf(a)), n = 11;
    for (let i = 2; i <= n; i++) {
      const t = (i - 1 + ((now * 1.6) % 1)) / n, d = w.from + (w.end - w.from) * Math.min(t, 0.93);
      ctx.beginPath();
      ctx.arc(w.px + Math.cos(d) * w.r, w.py + Math.sin(d) * w.r, unit * 0.055, 0, 7);
      ctx.fillStyle = "#d23f5f";
      ctx.strokeStyle = "#fffaf0";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fill();
    }
  }
  function scissors(x, y, s, turn, open) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    for (const [color, w] of [["#fffaf0", 13], [INK, 7], ["#c3ccd3", 3]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.7, k * s * 0.42);
        ctx.lineTo(s * Math.cos(open), -k * s * Math.sin(open));
        ctx.moveTo(-s * 0.62, k * s * 0.62);
        ctx.arc(-s * 0.95, k * s * 0.62, s * 0.33, 0, 6.3);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Did a finger that moved from p to q cross one of the ropes of this monster?
  function cuts(a, p, q) {
    const { unit } = size(), way = arc(a, targetOf(a)), [kx, ky] = knot(a);
    return [[[a.x, a.y - unit * 0.3], [kx, ky]], [[a.x, a.y], [way.px, way.py]]].some(([u, v]) => crosses(p, q, u, v) || far(q, u, v) < 20);
  }
  return { hanger, grip, train, swinger, preview, arc, cuts, cutPoint: (a) => { const [kx, ky] = knot(a); return { x: (a.x + kx) / 2, y: (a.y + ky) / 2 }; } };
}

const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crosses = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
function far(p, a, b) { // distance from a point to a line piece
  const len = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len));
  return Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1]));
}
