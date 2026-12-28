// Draws the pile and plays the reactions. It never decides rules: it only shows the events from rules.js.
import { coverersOf, frogPlace, inflateLeft, isFree, isInflated, nextMeal, placeOf, throwsLeft } from "./rules.js";
import { GULP, PUFF, RADIUS } from "./geometry.js";
import { createPaint } from "./paint.js";
import { createRopes } from "./ropes.js";
import { T } from "./words.js";

const INK = "#2b2430", PAPER = "#fffaf0";
const RIM = 8; // sticker edge, in art pixels: it cuts every monster out from the one under it
const ART = ["face-sleep", "face-half", "face-angry", "face-happy", "nose", "ears", "belly", "gulp", "portal1", "portal2", "bomb", "frog", "mimic", "spark", ...Array.from({ length: 8 }, (_, i) => `blob${i + 1}`)];
const COLOR = { bomb: "#ef7d22", mimic: "#8d6fd6" }; // what they splash; everybody else splashes the colour of its body
const CRAYONS = ["#e0592a", "#2a9c8a", "#e5a81f", "#6b57c9", "#d23f5f", "#3577c4"];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (a, b) => a + Math.random() * (b - a);

const art = {};
const image = (src) => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = no;
  i.src = src;
});
// The published copy lists its .png files, so nothing is asked for in vain.
const pngs = document.documentElement.dataset.png?.split(" ");
export const artUrl = (name) => `art/${name}.${pngs?.includes(name) ? "png" : "svg"}`;
async function loadOne(name) {
  const img = pngs ? await image(artUrl(name)) : await image(`art/${name}.png`).catch(() => image(`art/${name}.svg`));
  const c = document.createElement("canvas");
  c.width = c.height = 384;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, 384, 384);
  const [r, g, b] = x.getImageData(192, 200, 1, 1).data; // body colour, for the arms
  // Flat copies: `shade` darkens a covered monster, `rim` is its paper edge, `cast` the shadow of that edge.
  const flat = (color, wide) => {
    const f = document.createElement("canvas"), pad = wide ? 24 : 0;
    f.width = f.height = 384 + pad * 2;
    const s = f.getContext("2d");
    for (let i = 0; i < (wide ? 24 : 1); i++) {
      const t = (i / 24) * 6.283, off = wide ? RIM * 1.5 : 0;
      s.drawImage(c, pad + Math.cos(t) * off, pad + Math.sin(t) * off);
    }
    s.globalCompositeOperation = "source-in";
    s.fillStyle = color;
    s.fillRect(0, 0, f.width, f.height);
    return f;
  };
  // Where the picture sits around the middle of the body. Bosses and hats have room on top.
  const box = /^(boss|hat)/.test(name) ? [-192, -224, 384] : name.startsWith("rare") ? [-140, -144, 280] : [-128, -128, 256];
  let shade = null; // only the first levels need it
  art[name] = { pic: c, box, rim: flat(PAPER, true), cast: flat(INK, true), color: COLOR[name] ?? `rgb(${r},${g},${b})`, get shade() { return shade ??= flat(INK); } };
}
export const loadArt = () => Promise.all(ART.map(loadOne));
// Bosses, visitors and hats are fetched when they are needed, and only one of each kind stays in memory.
async function fetchArt(name) {
  if (art[name]) return;
  const kind = name.replace(/[-\d].*/, "");
  await loadOne(name).catch(() => {});
  for (const other of Object.keys(art)) if (other !== name && other.replace(/[-\d].*/, "") === kind) delete art[other];
}

// A still picture of one trait, for the guide book.
export function drawTrait(canvas, trait) {
  const looks = { sneezer: "blob4", swallower: "blob7", sticky: "blob6", inflater: "blob5", lightSleeper: "blob2" };
  canvas.width = canvas.height = 144;
  const x = canvas.getContext("2d");
  const put = (name, dx = 0, dy = 0, size = 144) => x.drawImage(art[name].pic, dx + (144 - size) / 2, dy + (144 - size) / 2, size, size);
  if (trait === "sticky") {
    put("blob3", -34, 0, 84); put("face-sleep", -34, 0, 84);
    put("blob6", 34, 0, 84); put("face-sleep", 34, 0, 84);
    x.lineCap = "round";
    for (const [c, w] of [[INK, 15], ["#e5a81f", 9]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(52, 84); x.quadraticCurveTo(72, 98, 92, 84); x.stroke(); }
    return;
  }
  const line = (points, w = 9, c = "#c98a4a") => { x.lineCap = "round"; for (const [col, k] of [[INK, w + 6], [c, w]]) { x.strokeStyle = col; x.lineWidth = k; x.beginPath(); points.forEach(([px, py]) => x.lineTo(px, py)); x.stroke(); } };
  if (["bomb", "frog", "mimic"].includes(trait)) { put(trait); put("face-sleep"); return; }
  if (trait === "train") {
    line([[38, 92], [106, 92]]);
    for (const [name, dx] of [["blob3", 46], ["blob2", 2], ["blob1", -42]]) { put(name, dx, 12, 74); put("face-sleep", dx, 12, 74); }
    return;
  }
  if (trait === "hanger" || trait === "swinger") {
    line(trait === "hanger" ? [[72, 0], [72, 60]] : [[116, 0], [66, 62], [4, 20]]);
    put(trait === "hanger" ? "blob7" : "blob5", trait === "hanger" ? 0 : -6, 22, 96); put("face-sleep", trait === "hanger" ? 0 : -6, 22, 96);
    return;
  }
  if (trait === "boss") { image(artUrl("boss1")).then((i) => x.drawImage(i, -8, 0, 160, 160)); return; }
  if (trait === "portal") { put("portal1", 0, 0, 144); put("blob3", 0, 0, 96); put("face-sleep", 0, 0, 96); return; }
  if (trait === "lightSleeper") put("ears");
  put(looks[trait]);
  if (trait === "inflater") put("belly");
  if (trait === "swallower") put("gulp", 0, 17);
  if (trait === "swallower") x.drawImage(art["face-sleep"].pic, 0, 0, 384, 200, 0, -15, 144, 75);
  else put("face-sleep", 0, trait === "inflater" ? -15 : trait === "sneezer" ? -9 : 0);
  if (trait === "sneezer") put("nose");
  if (trait === "inflater") {
    x.fillStyle = INK;
    x.font = "900 34px 'Marker Felt', 'Comic Sans MS', sans-serif";
    x.textAlign = "center";
    x.fillText("3", 72, 108);
  }
}

// `meterAt()` = where the excitement meter is on the page, `filled()` = one drop of colour reached it,
// `bossHit(left)` = the boss felt that press.
export function createView(canvas, sound, { meterAt, filled, bossHit }) {
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = 1, unit = 60, floor = 0;
  let level = null, game = null, actors = new Map(), order = [];
  let bits = [], queue = [], now = 0, freeze = 0, shake = 0, hinted = null, party = null, finger = null, settled = 0, tally = null;
  let boss = null, rare = null, hat = null, away = { top: 0, bottom: 0 }, spoken = 0, slashes = [];
  let drops = [], hot = false, flames = 0, helped = true, nextBubble = 2, cam = { hold: 0, z: 1, x: 0, y: 0 };
  let blasts = [];
  const paint = createPaint();
  const ropes = createRopes({ ctx, size: () => ({ W, H, unit, now }), radius: (a) => radius(a), actor: (id) => actors.get(id), onPage: (p) => onPage(p), limb: (...a) => limb(...a), hand: (...a) => hand(...a) });

  const at = (delay, fn) => queue.push({ t: now + delay, fn });

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    paint.resize(W, H, dpr);
    if (!level) return;
    const reach = (m) => RADIUS * (m.trait === "inflater" || m.trait === "swallower" ? PUFF : m.trait === "lightSleeper" || m.portal || m.trait === "frog" ? 1.42 : 1.12);
    const spots = level.monsters.flatMap((m) => [m, ...otherPlaces(m).map((p) => ({ ...p, trait: "normal" }))]);
    const xs = spots.flatMap((m) => [m.x - reach(m), m.x + reach(m)]);
    const top = Math.max(...spots.map((m) => m.y + Math.max(reach(m) + (hat ? 0.25 : 0), m.heldBy ? 1.4 : m.trait === "swinger" ? 1.65 : 0)));
    const low = Math.min(...level.monsters.map((m) => m.y));
    const left = Math.min(...xs), right = Math.max(...xs);
    const size = boss ? Math.min(W * 0.4, H * (H < 640 ? 0.145 : 0.185), 190) : 0;
    const ceiling = level.guide ? Math.max(224, spoken) : 152; // under the line of text, which is longer in some languages
    const roomTop = away.top || ceiling + (boss ? size * 1.22 : 0), roomBottom = away.bottom || 122;
    if (boss) Object.assign(boss, { x: W / 2, y: ceiling + (level.guide ? 12 : 8) + size * 0.8, size });
    unit = Math.max(8, Math.min((W - 20) / (right - left), (H - roomTop - roomBottom) / (top - low + RADIUS), 88)); // never below zero, however short the window (Android can split the screen)
    const height = (top - low + RADIUS) * unit;
    floor = roomTop + (H - roomTop - roomBottom + height) / 2;
    onPage = (p) => ({ x: W / 2 + (p.x - (left + right) / 2) * unit, y: floor - (p.y - low + RADIUS) * unit });
    for (const a of actors.values()) Object.assign(a, onPage(place(a)));
    if (rare) seat(rare);
  }
  let onPage = null;
  const otherPlaces = (m) => [m.portal, m.fall, ...(m.hops ?? [])].filter(Boolean);
  const place = (a) => a.spot ?? a.m;
  const inAir = (a) => !a.spot && (a.m.heldBy || a.m.trait === "swinger");
  // Who a nose points at, and in which direction. The target counts where it slept at first, not where a portal took it.
  const aim = (a) => a.landed ? a.m.portal.sneezeTarget : a.m.sneezeTarget;
  function aimAngle(a) {
    const from = place(a), to = actors.get(aim(a)).m;
    return Math.atan2(from.y - to.y, to.x - from.x);
  }
  // A mimic shows what it will do. It changes only after the press that taught it has played.
  const copies = (a) => a.m.trait === "mimic" && now > settled ? (a.copies = game.last) : a.copies;
  const hasNose = (a) => a.m.trait === "sneezer" || copies(a) === "sneezer";
  new ResizeObserver(layout).observe(canvas);

  // `help`: the first levels paint covered monsters dark. After that the player reads the edges.
  // `room`: the start menu keeps the pile between its title and its buttons.
  function setLevel(nextLevel, nextGame, help, { room = { top: 0, bottom: 0 }, bossArt = null, hatArt = null, textEnds = 0 } = {}) {
    level = nextLevel;
    game = nextGame;
    bits = [];
    queue = [];
    party = null;
    helped = help;
    drops = [];
    paint.clear();
    cam.hold = 0;
    hinted = finger = tally = rare = null;
    away = room;
    spoken = textEnds;
    slashes = [];
    hat = hatArt;
    if (hat) fetchArt(hat);
    boss = bossArt ? { art: bossArt, x: 0, y: 0, size: 0, sq: 0, sqv: 0, hurt: 0, laugh: 0, out: 0, enter: 0.5 } : null;
    if (boss) fetchArt(bossArt);
    settled = now + 0.5;
    shake = freeze = 0;
    actors = new Map(level.monsters.map((m) => [m.id, {
      m, x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, rot: 0, vr: 0,
      sq: 0, sqv: 0, grow: 1, growV: 0, growTo: 1,
      face: null, faceUntil: 0, jitter: 0, phase: Math.random() * 6, fly: false, out: false, drop: 0,
      dim: 0, lit: true, blame: 0, meals: 0, inside: null, suck: null, spot: null, slide: null, absent: !!m.wave, copies: "normal",
    }]));
    sortOrder();
    layout();
    // Drop in from above, lowest first. Presses already count while this plays.
    [...actors.values()].sort((a, b) => a.m.y - b.m.y).forEach((a, i) => {
      a.drop = 0.03 * i + 0.24;
      a.dropTime = 0.24;
    });
  }

  // Lower layers first; a swollen monster goes on top of what it covers (a swallower stays under what sits on it).
  function sortOrder() {
    const height = (a) => {
      if (a.spot || inAir(a)) return 200 + (inAir(a) ? 50 : 0);
      if (!a.swollen) return a.m.layer;
      const over = a.m.trait === "swallower" ? a.m.coveredBy.filter((id) => game.here.has(id)) : [];
      return over.length ? Math.min(...over.map((id) => actors.get(id).m.layer)) - 0.5 : a.m.layer + 100;
    };
    order = [...actors.values()].sort((a, b) => height(a) - height(b));
  }

  const radius = (a) => RADIUS * unit * a.grow;

  // Topmost monster under the finger; otherwise the nearest one just beside it.
  function pick(px, py) {
    let near = null, best = 14;
    for (let i = order.length - 1; i >= 0; i--) {
      const a = order[i];
      if (!game.here.has(a.m.id)) continue;
      if (a.absent) continue;
      const d = Math.hypot(px - a.x, py - a.y) - radius(a);
      if (d <= 0) return a.m.id;
      if (d < best) { best = d; near = a.m.id; }
    }
    return near;
  }

  // The monster whose rope a finger crossed on its way from one point to another.
  function cut(x0, y0, x1, y1) {
    const a = order.find((o) => o.m.trait === "swinger" && game.here.has(o.m.id) && !o.swing && !o.fly && ropes.cuts(o, [x0, y0], [x1, y1]));
    if (!a) return null;
    slashes.push({ x0, y0, x1, y1, t: 0, ...ropes.cutPoint(a) });
    return a.m.id;
  }

  const squash = (id, power = 5) => { actors.get(id).sqv += power; };
  const show = (a, face, time) => { a.face = face; a.faceUntil = now + time; };

  function burst(x, y, n, make) {
    for (let i = 0; i < n; i++) bits.push({ t: 0, life: rand(0.35, 0.7), rot: rand(0, 6), vr: rand(-9, 9), x, y, g: 900, ...make(i) });
  }
  const puff = (a, n = 7) => burst(a.x + a.ox, a.y + a.oy, n, () => {
    const d = rand(0, 6.3), v = rand(120, 330);
    return { kind: "dash", vx: Math.cos(d) * v, vy: Math.sin(d) * v - 80, size: rand(8, 15), color: INK, g: 300 };
  });
  function wobbleAround(a, power) {
    for (const o of actors.values()) {
      if (o === a || o.fly) continue;
      const d = Math.hypot(o.x - a.x, o.y - a.y) / unit;
      if (d < 2.6) at(d * 0.05, () => { o.sqv += (power * (2.8 - d)) / 2.8; });
    }
  }

  // What every flying monster leaves behind: a splat on the page, loose drops, and one drop that runs to the meter.
  function colour(a, dir) {
    const x = a.x + a.ox, y = a.y + a.oy, { color } = art[a.m.look];
    paint.add(x, y, unit * rand(0.8, 1) * (hot ? 1.45 : 1), color, dir);
    burst(x, y, hot ? 12 : 7, () => {
      const d = dir + rand(-0.9, 0.9), v = rand(200, 620);
      return { kind: "drop", vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(7, 17), color };
    });
    drops.push({ x, y, t: 0, color, bend: rand(-0.35, 0.35) * W });
  }
  let spoke = 0; // in a long chain they do not all shout at the same moment
  function launch(a, vx, vy) {
    if (now - spoke > 0.09) { spoke = now; sound("splash"); sound("voice"); }
    a.fly = true;
    a.vx = vx;
    a.vy = vy;
    a.vr = (vx < 0 ? -1 : 1) * rand(3, 7);
    a.sqv = -9;
    show(a, "happy", 9);
    puff(a);
    colour(a, Math.atan2(vy, vx));
    wobbleAround(a, 4);
    // Everybody it swallowed flies out of its mouth, one after the other.
    [...actors.values()].filter((o) => o.inside === a).forEach((o, i) => at(0.03 + i * 0.09, () => {
      o.inside = o.suck = null;
      o.out = false;
      o.ox = a.x + a.ox - o.x;
      o.oy = a.y + a.oy - o.y;
      o.grow = 0.4;
      launch(o, (i % 2 ? -1 : 1) * rand(0.35, 0.8) * W, -rand(0.75, 1.05) * H);
    }));
  }
  // Flies from another place to where it now belongs: a hop, a fall from a rope, a throw by the boss.
  function slide(a, from, dur, lift, done) {
    a.slide = { x: from.x - a.x, y: from.y - a.y, t: 0, dur, lift, done };
    a.ox = a.slide.x;
    a.oy = a.slide.y;
  }
  // A stuck pair flies as one: the mate gets the same speed.
  function jumpOut(ids) {
    const all = ids.map((id) => actors.get(id));
    const side = all.reduce((s, a) => s + a.x, 0) / all.length < W / 2 ? -1 : 1;
    const vx = side * rand(0.25, 0.7) * W, vy = -(all.some((a) => a.meals) ? 1.4 : rand(2.1, 2.5)) * H; // slower with a full tummy, so the spit is seen
    all.forEach((a, i) => { a.sq = 0.28; at(0.05 + (all[0].m.pulls ? i * 0.09 : 0), () => launch(a, vx, vy)); }); // a train leaves one after the other
    return all[0];
  }

  // Plays the events of one press. Returns how long until the last one lands.
  // `last`: the press that empties the pile. The world slows down on the monster that ends it.
  function play(events, combo, last = 0) {
    hinted = null;
    const exits = events.filter((e) => e.type === "exit");
    const acts = events.filter((e) => ["sneeze", "boom", "swing"].includes(e.type));
    // Tack .. tack . tack tack: every link of a chain comes sooner than the one before.
    const gap = (step) => Math.max(0.085, 0.3 * 0.84 ** (step - 1));
    const boom = (step) => { let t = acts[0]?.type === "swing" ? 0.36 : 0.24; for (let i = 1; i < step; i++) t += gap(i); return t; };
    const byStep = (step) => exits.filter((e) => e.step === step);
    const doers = new Set(acts.map((e) => e.id)); // they leave when they sneeze, explode or swing
    const flewBy = (step) => exits.filter((x) => x.step <= step).length;
    const count = (e) => { if (flewBy(e.step) > 2) tally = { text: `${flewBy(e.step)}!`, size: e.step, t: 0, color: CRAYONS[e.step % CRAYONS.length] }; };
    // Sends off everybody one act threw out. Whoever is tied to the one before follows it.
    const send = (step, speed) => {
      let v = null, wait = 0;
      for (const e of byStep(step)) {
        const o = actors.get(e.id), tied = v && (e.by === "pull" || e.by === "stuck");
        if (!tied) { v = speed(o); wait = 0; } else if (e.by === "pull") wait += 0.08;
        if (doers.has(e.id)) { // hit, but about to do something itself
          o.front = true; o.vx = Math.sign(v[0]) * 60; o.sqv = -7; o.jitter = 0.3; show(o, "happy", 9);
        } else { const [vx, vy] = v; at(wait, () => launch(o, vx, vy)); }
      }
    };

    if (exits.length) {
      sound("pop", combo);
      const first = byStep(0).map((e) => e.id).filter((id) => !doers.has(id));
      if (first.length) {
        const a = jumpOut(first);
        at(0.05, () => { shake = Math.max(shake, Math.min(2.5 + combo * 0.7, 8) * (hot ? 1.5 : 1)); if (last && !acts.length) slowOn(a, last); });
      }
    }
    for (const e of acts) {
      const a = actors.get(e.id), t = boom(e.step), power = 1 + Math.min(e.step - 1, 4) * 0.3, final = e.step === acts.length;
      const big = e.step <= 2 || final;
      a.front = true;
      if (e.type === "sneeze") {
        const angle = aimAngle(a);
        const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
        at(t - Math.min(0.2, gap(e.step)), () => { a.growTo = 1.28 + e.step * 0.06; a.sneezing = true; sound("inhale", e.step); });
        at(t, () => {
          sound("sneeze", e.step);
          freeze = big ? 0.05 + 0.02 * power : 0.012;
          count(e);
          shake = Math.max(shake, 9 * power);
          a.sneezing = false;
          a.growTo = 1;
          const nx = a.x + a.ox + dx * radius(a), ny = a.y + a.oy + dy * radius(a);
          burst(nx, ny, big ? Math.round(28 * power) : 12, (i) => {
            const d = angle + rand(-0.5, 0.5), v = rand(300, 900) * power;
            return { kind: ["dash", "dot", "puff"][i % 3], vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(10, 24) * power, color: i % 3 ? "#35a7b5" : INK, g: 200 };
          });
          launch(a, -dx * W * 1.7, -dy * H * 0.9 - H * 1.1);
          send(e.step, () => [dx * W * 2.4, dy * H * 1.5 - H * 0.7]);
          if (last && final) slowOn(a, last);
        });
      } else if (e.type === "boom") {
        at(t - Math.min(0.2, gap(e.step)), () => { a.growTo = 1.35; a.growV = 5; a.jitter = 0.3; sound("inhale", e.step); });
        at(t, () => {
          const x = a.x + a.ox, y = a.y + a.oy;
          sound("sneeze", e.step + 2);
          freeze = big ? 0.075 : 0.03;
          count(e);
          shake = Math.max(shake, 14 * power);
          colour(a, null);
          a.fly = a.out = true; // the bomb itself is gone in the blast
          burst(x, y, Math.round(26 * power), (i) => {
            const d = rand(0, 6.3), v = rand(250, 1000);
            return { kind: ["drop", "dash", "puff", "star"][i % 4], vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(14, 34), color: ["#ef7d22", INK, "#8a8276", "#fbcf5b"][i % 4], g: 200 };
          });
          blasts.push({ x, y, t: 0, r: unit * 1.9 });
          wobbleAround(a, 8);
          send(e.step, (o) => {
            const d = Math.atan2(o.y - y, o.x - x) + rand(-0.15, 0.15);
            return [Math.cos(d) * W * 2.1, Math.sin(d) * H * 0.9 - H * 0.75];
          });
          if (last && final) slowOn(a, last);
        });
      } else {
        const to = actors.get(e.target), way = ropes.arc(a, onPage(to.m));
        at(Math.max(0, t - 0.36), () => { a.swing = { ...way, t: 0 }; sound("inhale", 2); });
        at(t, () => {
          const side = Math.sign(to.x - a.x) || 1;
          a.swing = null;
          a.cut = true;
          sound("sneeze", e.step);
          freeze = 0.07;
          count(e);
          shake = Math.max(shake, 11);
          burst(a.x + a.ox, a.y + a.oy, 20, (i) => { const d = rand(-0.8, 0.8) + (side > 0 ? 0 : 3.14), v = rand(250, 800); return { kind: ["dash", "star"][i % 2], vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(10, 24), color: i % 2 ? "#fbcf5b" : INK, g: 200 }; });
          launch(a, side * W * 1.1, -H * 1.5);
          send(e.step, () => [side * W * 2.3, -H * 0.8]);
          if (last && final) slowOn(a, last);
        });
      }
    }

    const over = acts.length ? boom(acts.length) + 0.05 : 0.08;
    let end = over;
    settled = now + over + 0.1;
    for (const e of events) {
      const a = actors.get(e.id);
      if (e.type === "blocked") {
        show(a, "angry", 0.75);
        a.jitter = 0.35;
        a.sqv = -6;
        shake = Math.max(shake, 7);
        sound("angry");
        for (const id of e.by) { squash(id, -4); actors.get(id).blame = 1.1; }
        end = 0;
      } else if (e.type === "jump") {
        a.sq = 0.28;
        at(0.06, () => { a.warping = true; a.growTo = 0.02; a.growV = -4; puff(a, 5); sound("inhale", 1); });
        at(0.26, () => {
          a.warping = false;
          a.landed = true;
          a.spot = a.m.portal;
          Object.assign(a, onPage(a.spot));
          a.grow = 0.05;
          a.growTo = 1;
          a.growV = 14;
          sortOrder();
          puff(a, 9);
          show(a, "happy", 0.5);
          wobbleAround(a, -5);
          sound("pop", combo);
        });
        end = Math.max(end, 0.3);
        settled = now + 0.4;
      } else if (e.type === "eat") {
        const meal = e.meal.map((id) => actors.get(id));
        at(over, () => {
          sound("gulp", e.size);
          a.gulping = 0.34;
          for (const o of meal) { o.suck = { by: a, t: 0 }; show(o, "happy", 1); }
        });
        at(over + 0.26, () => {
          for (const o of meal) { o.inside = a; o.out = true; }
          a.meals = e.size;
          a.swollen = true;
          a.growTo = GULP[e.size] ?? 6; // full: it fills the page
          a.growV = 7;
          a.sqv = 9;
          sortOrder();
          wobbleAround(a, -6);
          shake = Math.max(shake, 4 + e.size * 2);
        });
        end = Math.max(end, over + 0.3);
        settled = now + end + 0.1;
      } else if (e.type === "fall" || e.type === "hop") {
        const falls = e.type === "fall", to = falls ? a.m.fall : frogPlace(a.m, game.moves);
        at(over, () => {
          if (a.fly) return;
          const from = { x: a.x + a.ox, y: a.y + a.oy };
          a.spot = to;
          Object.assign(a, onPage(place(a)));
          sortOrder();
          if (falls) { show(a, "angry", 0.4); sound("inhale", 0); } else { a.sq = 0.3; sound("stir"); }
          slide(a, from, falls ? 0.3 : 0.26, falls ? 0 : unit * 1.1, () => {
            a.sqv += falls ? 11 : 7;
            wobbleAround(a, falls ? 8 : 3);
            puff(a, falls ? 9 : 4);
            if (falls) { shake = Math.max(shake, 6); sound("touch"); }
          });
        });
        end = Math.max(end, over + 0.32);
        settled = Math.max(settled, now + over + 0.36);
      } else if (e.type === "hit") {
        const wait = over + 0.42; // the drops of colour need this long to get there
        at(wait, () => {
          if (!boss) return;
          boss.hurt = 0.4;
          boss.sqv = -4 - Math.min(e.damage, 12) * 0.5;
          shake = Math.max(shake, 4 + Math.min(e.damage, 14));
          sound("angry");
          tally = { text: `-${e.damage}`, size: Math.min(e.damage, 14), t: 0, color: "#d23f5f", y: boss.y };
          burst(boss.x, boss.y, 8 + e.damage * 2, (i) => { const d = rand(0, 6.3), v = rand(200, 700); return { kind: ["star", "drop"][i % 2], vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(10, 22), color: CRAYONS[i % CRAYONS.length] }; });
          bossHit(e.left);
        });
        end = Math.max(end, wait);
      } else if (e.type === "throw") {
        const wait = over + 0.6;
        at(wait, () => { boss.sqv = 7; boss.laugh = 0.7; });
        e.ids.forEach((id, i) => at(wait + 0.12 + i * 0.12, () => {
          const o = actors.get(id);
          o.absent = false;
          o.dropTime = o.drop = 0;
          show(o, "angry", 0.6);
          sound("pop", 0);
          slide(o, boss, 0.34, unit * 0.8, () => { o.sqv += 10; wobbleAround(o, 7); puff(o, 7); shake = Math.max(shake, 7); });
        }));
        settled = Math.max(settled, now + wait + 0.5 + e.ids.length * 0.12);
        end = Math.max(end, wait);
      } else if (e.type === "scatter") {
        e.ids.forEach((id, i) => at(over + 0.75 + i * 0.05, () => { const o = actors.get(id); if (!o.absent) launch(o, (o.x < W / 2 ? -1 : 1) * rand(0.4, 1.2) * W, -rand(1.4, 2) * H); }));
        end = Math.max(end, over + 1);
      } else if (e.type === "stir") {
        at(over, () => { a.stirred = true; a.sqv -= 3; sound("stir"); });
      } else if (e.type === "wake") {
        at(over, () => { a.stirred = false; show(a, "angry", 0.95); a.jitter = 0.4; a.sqv = -8; shake = Math.max(shake, 7); sound("angry"); });
      } else if (e.type === "count") {
        at(over, () => { a.shown = e.left; a.growTo = 1 + 0.16 * (1 - e.left / a.m.inflateAfter); a.sqv -= 3; sound("count"); });
      } else if (e.type === "inflate") {
        at(over, () => {
          a.shown = 0;
          a.swollen = true;
          a.growTo = PUFF;
          a.growV = 6;
          show(a, "happy", 0.6);
          sortOrder();
          wobbleAround(a, -7);
          shake = Math.max(shake, 6);
          sound("inflate");
        });
      }
    }
    if (boss && last) {
      at(over + 0.45, () => { boss.out = 0.01; boss.laugh = 0; freeze = 0.12; shake = 20; sound("sneeze", 5); });
      for (let i = 0; i < 6; i++) at(over + 0.5 + i * 0.09, () => burst(boss.x + rand(-0.4, 0.4) * boss.size, boss.y + rand(-0.4, 0.4) * boss.size, 14, (k) => { const d = rand(0, 6.3), v = rand(200, 800); return { kind: ["star", "drop", "puff"][k % 3], vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(14, 30), color: CRAYONS[(k + i) % CRAYONS.length] }; }));
      end = Math.max(end, over + 1.1);
    }
    return end;
  }

  // Funny beat before a restart: "stuck" looks around and sags, "lost" is a furious pile.
  function gag(kind) {
    sound(kind === "spent" ? "stuck" : kind === "full" ? "lost" : kind);
    if (boss) boss.laugh = 1.4;
    if (kind === "full") return; // the swallower already fills the page
    let i = 0;
    for (const a of actors.values()) {
      if (a.fly || a.inside || a.absent) continue;
      const wait = i++ * 0.04;
      at(wait, () => {
        show(a, kind === "lost" ? "angry" : "half", 2);
        a.sqv = kind === "lost" ? -9 : 8;
        a.jitter = kind === "lost" ? 0.8 : 0.25;
      });
      at(0.7 + wait, () => { a.fly = true; a.vx = rand(-90, 90); a.vy = -rand(80, 260); a.vr = rand(-3, 3); a.fall = true; });
    }
  }

  // After the gag: whoever is still in the pile climbs back to its place.
  function resume() {
    queue = [];
    for (const a of actors.values()) {
      if (!game.here.has(a.m.id) || !a.fall) { if (game.here.has(a.m.id)) a.face = null, a.faceUntil = 0; continue; }
      Object.assign(a, { fly: false, fall: false, out: false, vx: 0, vy: 0, rot: 0, vr: 0, faceUntil: 0, jitter: 0, ox: 0, oy: 0, drop: 0.3, dropTime: 0.24 });
    }
    settled = now + 0.4;
  }
  function slowOn(a, seconds) {
    if (!calm) cam = { ...cam, hold: seconds, x: a.x + a.ox, y: a.y + a.oy };
  }
  // The meter is full: the page catches fire until it runs out.
  function ignite() {
    hot = true;
    freeze = 0.07;
    shake = Math.max(shake, 15);
    tally = { text: T.fire, size: 6, t: -0.35, color: "#ef7d22" };
    for (let i = 0; i < 26; i++) at(i * 0.012, () => burst(W * rand(0, 1), H * rand(0.9, 1), 1, () => ({ kind: "drop", vx: rand(-80, 80), vy: -rand(500, 1500), size: rand(8, 18), color: i % 2 ? "#fbcf5b" : "#ef7d22", g: 200 })));
  }
  // The free monsters stretch one after the other: "these can be pressed", not "this one is right".
  function stir(ids) {
    const a = actors.get(ids[Math.floor(now) % ids.length]);
    a.sqv += 7;
    a.jitter = 0.25;
    at(0.3, () => { a.sqv += 5; });
  }

  const cheer = (text) => { tally = { text, size: 0, t: 0, color: "#e5a81f" }; };
  // `small`: between endless piles. The big crayon sun is only for a finished level.
  function celebrate(small) {
    sound("win");
    if (!small) party = { t: 0, color: "#fbcf5b" };
    // The colours take the whole page, from the middle out.
    const shades = Object.keys(art).filter((n) => n.startsWith("blob")).map((n) => art[n].color).sort(() => Math.random() - 0.5);
    const across = Math.min(W, H);
    [...shades, ...shades].slice(0, small ? 5 : 15).forEach((color, i, all) => at(i * 0.022, () => {
      const t = i * 2.4, d = i ? 0.16 + (0.38 * i) / all.length : 0;
      paint.add(W * (0.5 + Math.cos(t) * d), H * (0.44 + Math.sin(t) * d), across * rand(0.2, 0.28) * (small ? 0.75 : 1.15), color);
    }));
    shake = Math.max(shake, small ? 7 : 13);
    [[0.5, 0.42], [0.18, 0.3], [0.82, 0.3], [0.3, 0.55], [0.7, 0.55]].forEach(([x, y], k) => at(k * 0.09, () =>
      burst(W * x, H * y, 20, (i) => {
        const d = (i / 20) * 6.3 + rand(-0.2, 0.2), v = rand(200, 720);
        return { kind: ["star", "curl", "dash", "zig"][i % 4], vx: Math.cos(d) * v, vy: Math.sin(d) * v - 200, size: rand(12, 26), life: rand(0.8, 1.5), color: CRAYONS[(i + k) % CRAYONS.length] };
      })));
  }

  // ---- every frame ----

  function step(dt) {
    now += dt;
    paint.step(dt);
    for (const d of drops) if ((d.t += dt / 0.5) >= 1) filled();
    drops = drops.filter((d) => d.t < 1);
    flames += ((hot ? 1 : 0) - flames) * Math.min(1, dt * 5);
    // Now and then a sleeper blows a bubble from its nose, so a quiet page is never still.
    if (now > nextBubble) {
      nextBubble = now + rand(1.4, 3);
      const asleep = order.filter((a) => game.here.has(a.m.id) && !a.absent && a.faceUntil < now && !a.dropTime && !a.bubble && a.m.trait !== "swallower" && a.m.trait !== "sneezer");
      if (asleep.length && game.status === "playing") asleep[Math.floor(Math.random() * asleep.length)].bubble = 0.001;
    }
    const due = queue.filter((q) => q.t <= now);
    if (due.length) {
      queue = queue.filter((q) => q.t > now);
      due.sort((a, b) => a.t - b.t).forEach((q) => q.fn());
    }
    shake *= Math.exp(-9 * dt);
    if (party) party.t += dt;
    if (tally) tally.t += dt;
    for (const a of actors.values()) {
      a.drop = Math.max(0, a.drop - dt);
      if (a.drop === 0 && a.dropTime) { a.dropTime = 0; a.sqv += 5; }
      a.jitter = Math.max(0, a.jitter - dt);
      a.blame = Math.max(0, a.blame - dt);
      a.gulping = Math.max(0, (a.gulping ?? 0) - dt);
      if (a.suck) a.suck.t = Math.min(1, a.suck.t + dt / 0.26);
      if (a.swing) {
        const w = a.swing, d = w.from + (w.end - w.from) * (w.t = Math.min(1, w.t + dt / 0.36)) ** 2.2 * 0.95;
        a.ox = w.px + Math.cos(d) * w.r - a.x;
        a.oy = w.py + Math.sin(d) * w.r - a.y;
      } else if (inAir(a) && !a.fly) a.ox = Math.sin(now * 1.4 + a.phase) * unit * 0.05;
      if (a.slide && a.fly) a.slide = null;
      if (a.slide) {
        const w = a.slide, k = (w.t = Math.min(1, w.t + dt / w.dur)), left = w.lift ? 1 - k : 1 - k * k;
        a.ox = w.x * left;
        a.oy = w.y * left - Math.sin(k * 3.14) * w.lift;
        if (k === 1) { a.slide = null; a.ox = a.oy = 0; w.done(); }
      }
      // Bright = can leave now. Dark = somebody is on top of it.
      if (now > settled && game.here.has(a.m.id)) {
        const lit = !helped || isFree(game, a.m.id);
        if (lit && !a.lit) a.sqv += 5; // just uncovered: a little hop
        a.lit = lit;
      }
      a.dim += ((a.lit || a.fly ? 0 : 1) - a.dim) * Math.min(1, dt * 12);
      a.sqv += (-420 * a.sq - 17 * a.sqv) * dt;
      a.sq += a.sqv * dt;
      a.growV += (300 * (a.growTo - a.grow) - 15 * a.growV) * dt;
      a.grow += a.growV * dt;
      if (a.bubble && ((a.bubble += dt / 2.2) >= 1 || a.fly)) {
        a.bubble = 0;
        if (!a.fly) burst(a.x + radius(a) * 0.3, a.y - radius(a) * 0.02, 5, () => ({ kind: "dot", vx: rand(-120, 120), vy: rand(-150, 40), size: 9, color: "#5aa9c9", life: 0.3 }));
      }
      if (a.fly && !a.fall && !a.out && now > (a.dripAt ?? 0) && bits.length < 260) { // a trail of its own colour
        a.dripAt = now + 0.022;
        bits.push({ kind: "drop", t: 0, life: rand(0.25, 0.5), rot: 0, vr: 0, g: 500, x: a.x + a.ox + rand(-0.2, 0.2) * unit, y: a.y + a.oy, vx: a.vx * 0.15, vy: a.vy * 0.15, size: rand(9, hot ? 26 : 18), color: hot && Math.random() < 0.6 ? "#fbcf5b" : art[a.m.look].color });
      }
      if (a.fly) {
        a.vy += (a.fall ? 2600 : H * 1.2) * dt;
        a.ox += a.vx * dt;
        a.oy += a.vy * dt;
        a.rot += a.vr * dt;
        const x = a.x + a.ox, y = a.y + a.oy, r = radius(a) * 2;
        a.out ||= x < -r || x > W + r || y < -r || y > H + r; // gone is gone: nobody falls back in from above
      }
    }
    for (const b of blasts) b.t += dt / 0.4;
    blasts = blasts.filter((b) => b.t < 1);
    for (const l of slashes) l.t += dt / 0.25;
    slashes = slashes.filter((l) => l.t < 1);
    if (boss) stepBoss(dt);
    if (rare) stepRare(dt);
    for (const b of bits) {
      b.t += dt;
      b.vx *= 1 - 2.2 * dt;
      b.vy += (b.g - 2.2 * b.vy) * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
    }
    bits = bits.filter((b) => b.t < b.life);
  }

  // Runs fn with the canvas placed on the monster: body radius = 92 art pixels, centred on 0,0.
  function onBody(a, fn) {
    const boil = Math.floor(now * 7 + a.phase * 9); // hand-drawn flicker, a few times a second
    const breath = a.fly ? 0 : Math.sin(now * 2 + a.phase) * 0.022;
    const sq = Math.max(-0.35, Math.min(0.35, a.sq)) + breath;
    const j = a.jitter > 0 ? Math.sin(now * 70 + a.phase) * unit * 0.07 : 0;
    const nervous = !a.fly && a.m.trait === "inflater" && a.shown === 1 ? Math.sin(now * 45) * unit * 0.018 : 0;
    const k = a.dropTime ? Math.min(1, a.drop / a.dropTime) : 0;
    const r = radius(a), s = r / 92;
    ctx.save();
    if (a.suck) { // stretched and pulled into the mouth
      const q = a.suck.t ** 2, by = a.suck.by, turn = Math.atan2(by.y - a.y, by.x - a.x);
      ctx.translate((by.x - a.x) * q, (by.y - a.y) * q);
      ctx.translate(a.x, a.y);
      ctx.rotate(turn);
      ctx.scale((1 - q * 0.85) * (1 + Math.sin(q * 3.14) * 0.5), 1 - q * 0.9);
      ctx.rotate(-turn);
      ctx.translate(-a.x, -a.y);
    }
    ctx.translate(a.x + a.ox + j + nervous, a.y + a.oy + r - (k * k) * H * 0.9);
    if (a.warping) ctx.translate(0, -r), ctx.rotate(now * 18), ctx.translate(0, r);
    if (a.fly) ctx.translate(0, -r), ctx.rotate(a.rot), ctx.translate(0, r);
    ctx.rotate(((boil * 37) % 5 - 2) * 0.006);
    ctx.scale(s * (1 + sq * 0.8), s * (1 - sq));
    ctx.translate(0, -92);
    fn();
    ctx.restore();
  }
  const pic = (name, what = "pic") => {
    const a = art[name];
    if (!a) return; // still being fetched
    const [x, y, w] = a.box, pad = what === "rim" || what === "cast" ? (24 * w) / 384 : 0;
    ctx.drawImage(a[what], x - pad, y - pad, w + pad * 2, w + pad * 2);
  };
  const DARK = 0.5;
  const darken = (a, name, power = DARK) => {
    if (a.dim < 0.02) return;
    ctx.globalAlpha = a.dim * power;
    pic(name, "shade");
    ctx.globalAlpha = 1;
  };

  function drawMonster(a) {
    const { m } = a;
    onBody(a, () => {
      const deep = helped ? 0 : 1; // without the dark paint, the shadow has to say who is on top
      ctx.globalAlpha = 0.3 + deep * 0.12;
      ctx.translate(3, 11 + deep * 3);
      pic(m.look, "cast");
      ctx.translate(-3, -11 - deep * 3);
      ctx.globalAlpha = 1;
      if (m.trait === "lightSleeper") pic("ears", "rim");
      pic(m.look, "rim");
      if (m.trait === "lightSleeper") { pic("ears"); darken(a, "ears"); }
      pic(m.look);
      if (m.trait === "inflater") {
        pic("belly");
        const left = a.shown ?? inflateLeft(game, m.id);
        if (left > 0) {
          ctx.fillStyle = left === 1 ? "#c02f2f" : INK;
          ctx.font = "900 62px 'Marker Felt', 'Chalkboard SE', 'Comic Sans MS', sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(left, 0, 42);
        }
      }
      if (m.trait === "swallower") {
        ctx.save();
        ctx.translate(0, 30);
        const open = 1 + Math.sin(now * 3 + a.phase) * 0.06 + (a.gulping > 0 ? 0.35 : 0);
        ctx.scale(open, open);
        ctx.rotate(-now * 1.6);
        pic("gulp");
        ctx.restore();
        // Room left in the tummy: three teeth, one filled per meal.
        for (let i = 0; i < m.fullAfter; i++) {
          ctx.beginPath();
          ctx.arc((i - 1) * 24, -70 + Math.abs(i - 1) * 5, 9, 0, 7);
          ctx.fillStyle = i < a.meals ? "#c02f2f" : PAPER;
          ctx.fill();
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      }
      if (m.trait === "inflater" || m.trait === "swallower") ctx.translate(0, -26);
      if (m.trait === "sneezer") ctx.translate(0, -16);
      const face = a.faceUntil > now ? `face-${a.face}` : a.sneezing ? "face-happy" : a.stirred ? "face-half" : "face-sleep";
      if (m.trait === "swallower") ctx.drawImage(art[face].pic, 0, 0, 384, 200, -128, -128, 256, 133.3); // eyes only: it has its own mouth
      else pic(face);
      if (m.trait === "inflater" || m.trait === "swallower") ctx.translate(0, 26);
      if (m.trait === "sneezer") ctx.translate(0, 16);
      darken(a, m.look);
      if (hat && (m.trait === "normal" || m.trait === "sticky")) { // a bit small, so it does not hide the neighbours
        ctx.save();
        ctx.translate(0, -70);
        ctx.scale(0.8, 0.8);
        ctx.translate(0, 70);
        pic(hat);
        ctx.restore();
      }
      if (m.trait === "bomb") spark(52, -118, a);
      if (m.trait === "mimic") { if (copies(a) === "bomb") spark(0, -108, a); }
      if (a.bubble) {
        const k = Math.sin(Math.min(1, a.bubble * 1.25) * 1.57) * (1 + Math.sin(now * 5) * 0.06), size = 22 * k;
        ctx.beginPath();
        ctx.arc(14 + size * 0.7, 6 - size * 0.4, size, 0, 7);
        ctx.fillStyle = "#c9ecf5cc";
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(14 + size * 0.7, 6 - size * 0.4, size * 0.6, 3.5, 4.5);
        ctx.strokeStyle = "#fff";
        ctx.stroke();
      }
    });
  }
  // A burning fuse. It burns quicker when the bomb is about to go.
  function spark(x, y, a) {
    const k = 0.42 + 0.12 * Math.sin(now * 23 + a.phase) + (a.growTo > 1.2 ? 0.5 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(now * 3 + a.phase);
    ctx.scale(k, k);
    pic("spark");
    ctx.restore();
  }
  // Drawn after the target too, so the nose always shows who it points at.
  function drawNose(a) {
    const { m } = a;
    onBody(a, () => {
      const angle = aimAngle(a);
      ctx.rotate(angle);
      if (Math.cos(angle) < 0) ctx.scale(1, -1);
      const swell = a.sneezing ? 1.25 : 1 + Math.sin(now * 2 + a.phase) * 0.03;
      ctx.scale(swell, swell);
      pic("nose", "rim");
      pic("nose");
      darken(a, "nose", 0.22); // the trait must stay readable
    });
  }

  function limb(points, color, width) {
    for (const [c, w] of [[INK, width + unit * 0.09], [color, width]]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(points[0], points[1]);
      ctx.quadraticCurveTo(points[2], points[3], points[4], points[5]);
      ctx.stroke();
    }
  }
  function hand(x, y, color, r) {
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = unit * 0.045;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
    ctx.stroke();
  }
  // `a` covers `b` but is painted under it: its arms reach over, so the picture still says "a is on top".
  function hug(a, b) {
    const d = Math.atan2(b.y - a.y, b.x - a.x), [dx, dy] = [Math.cos(d), Math.sin(d)];
    const ra = RADIUS * unit, rb = radius(b), color = art[a.m.look].color;
    for (const side of [-1, 1]) {
      const px = -dy * side, py = dx * side;
      const x0 = a.x + dx * ra * 0.35 + px * ra * 0.8, y0 = a.y + dy * ra * 0.35 + py * ra * 0.8;
      const x2 = b.x + dx * rb * 0.1 + px * rb * 0.42, y2 = b.y + dy * rb * 0.1 + py * rb * 0.42;
      limb([x0, y0, (x0 + x2) / 2 + px * ra * 0.45, (y0 + y2) / 2 + py * ra * 0.45, x2, y2], color, unit * 0.15);
      hand(x2, y2, color, unit * 0.13);
    }
  }
  function holdHands(a, b) {
    const ax = a.x + a.ox, ay = a.y + a.oy, bx = b.x + b.ox, by = b.y + b.oy;
    const mx = (ax + bx) / 2, my = (ay + by) / 2 + Math.sin(now * 2 + a.phase) * unit * 0.03;
    for (const [x, y, o] of [[ax, ay, a], [bx, by, b]]) {
      const color = art[o.m.look].color, r = radius(o) * 0.55, len = Math.hypot(mx - x, my - y) || 1;
      const sx = x + ((mx - x) / len) * r, sy = y + ((my - y) / len) * r + radius(o) * 0.25;
      limb([sx, sy, (sx + mx) / 2, (sy + my) / 2 + unit * 0.16, mx, my], color, unit * 0.17);
    }
    hand(mx - unit * 0.06, my, art[a.m.look].color, unit * 0.16);
    hand(mx + unit * 0.08, my + unit * 0.02, art[b.m.look].color, unit * 0.14);
  }

  function scribbleRing(x, y, r, color, width, dash) {
    const n = Math.floor(now * 7);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash ?? []);
    ctx.beginPath();
    for (let i = 0; i <= 34; i++) {
      const t = (i / 32) * 6.283, w = r + Math.sin(i * 2.3 + n * 1.7) * r * 0.03;
      ctx.lineTo(x + Math.cos(t) * w, y + Math.sin(t) * w);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The next meal is always visible: dashes stream from it into the mouth.
  function suction(a, b) {
    const x0 = b.x, y0 = b.y, x1 = a.x, y1 = a.y + radius(a) * 0.33, len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
    for (const [color, w] of [[PAPER, 8], [INK, 3.5]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      for (let i = 0; i < 6; i++) {
        const side = (i % 3) - 1, k = (now * 0.9 + i / 6) % 1;
        const point = (t) => { const s = side * unit * 0.36 * (1 - t); return [x0 + (x1 - x0) * t + nx * s, y0 + (y1 - y0) * t + ny * s]; };
        ctx.beginPath();
        ctx.moveTo(...point(k * 0.8));
        ctx.lineTo(...point(Math.min(1, k * 0.8 + 0.14)));
        ctx.stroke();
      }
    }
  }
  // A portal: a spinning ring behind the monster, the same colour ring where it will land, and dots running between them.
  const portals = () => [...actors.values()].filter((a) => a.m.portal)
    .map((a, i) => ({ a, art: `portal${(i % 2) + 1}`, color: ["#8a4fd3", "#1f9e63"][i % 2] }))
    .filter(({ a }) => !a.landed && !a.fly && !a.front && !a.inside && !a.suck && !a.dropTime);
  function drawPortal(p, name, size, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(-now * 1.4);
    const s = (RADIUS * unit * size) / 92;
    ctx.scale(s, s);
    pic(name);
    ctx.restore();
  }
  // Where a frog goes after the next press, or where a hanging monster will land.
  function nextPlace(a) {
    if (a.fly || a.dropTime || a.slide || a.absent || !game.here.has(a.m.id) || game.status !== "playing" || now < settled) return;
    if (inAir(a) && a.m.heldBy) drawLanding({ a, to: a.m.fall, color: "#b0703a" });
    else if (a.m.trait === "frog") drawLanding({ a, to: frogPlace(a.m, game.moves + 1) ?? a.m, color: "#2f7420" });
  }
  function drawLanding({ a, art: name, color, to }) {
    const p = onPage(to ?? a.m.portal), lift = Math.min(H * 0.16, Math.hypot(p.x - a.x, p.y - a.y) * 0.45);
    if (name) drawPortal(p, name, 1.02 + Math.sin(now * 3) * 0.04, 0.6);
    scribbleRing(p.x, p.y, RADIUS * unit, PAPER, 9);
    scribbleRing(p.x, p.y, RADIUS * unit, color, 5, [12, 9]);
    for (let i = 0; i < 9; i++) {
      const t = (now * 0.35 + i / 9) % 1, u = 1 - t;
      const x = u * u * a.x + 2 * u * t * (a.x + p.x) / 2 + t * t * p.x;
      const y = u * u * a.y + 2 * u * t * (Math.min(a.y, p.y) - lift) + t * t * p.y;
      ctx.beginPath();
      ctx.arc(x, y, unit * (0.05 + 0.04 * Math.sin(t * 3.14)), 0, 7);
      ctx.fillStyle = color;
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fill();
    }
  }
  // Tutorial finger: comes from below and taps.
  function drawFinger(a) {
    const push = Math.max(0, Math.sin(now * 5)) * unit * 0.2, s = unit / 62;
    ctx.save();
    if (a.m.trait === "swinger") { const c = ropes.cutPoint(a); ctx.translate(c.x + Math.sin(now * 4) * unit * 0.7, c.y + unit * 0.15); } // swipes over the rope
    else ctx.translate(a.x + radius(a) * 0.12 + push, a.y + radius(a) * 0.2 + push * 1.6);
    ctx.rotate(-0.42);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-9, 34);
    ctx.lineTo(-10, 6);
    ctx.quadraticCurveTo(-9, -5, 0, -5);
    ctx.quadraticCurveTo(9, -5, 10, 6);
    ctx.lineTo(11, 30);
    ctx.quadraticCurveTo(38, 30, 38, 48);
    ctx.lineTo(35, 78);
    ctx.lineTo(-10, 78);
    ctx.quadraticCurveTo(-30, 54, -26, 42);
    ctx.quadraticCurveTo(-20, 32, -9, 48);
    ctx.closePath();
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // How many flew in this chain.
  function drawTally() {
    if (!tally || tally.t > 0.9) return;
    const age = Math.max(0, tally.t);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (0.9 - tally.t) * 4);
    ctx.translate(W / 2, tally.y ?? (boss ? floor - unit * 2.4 : H * 0.3));
    ctx.rotate(-0.08);
    ctx.direction = /\d/.test(tally.text) ? "ltr" : "rtl";
    const s = 1 + 0.5 * Math.exp(-age * 14) + Math.min(tally.size, 16) * 0.03;
    ctx.scale(s, s);
    ctx.font = "900 78px 'Marker Felt', 'Chalkboard SE', 'Comic Sans MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [color, w] of [[INK, 22], [PAPER, 12]]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.strokeText(tally.text, 0, 0); }
    ctx.fillStyle = tally.color;
    ctx.fillText(tally.text, 0, 0);
    ctx.restore();
  }

  // Stars, curls and zigzags are drawn once and then stamped: a hundred crossing lines at once made the screen stop for a moment.
  const stamps = {};
  function scribble(kind, color) {
    if (stamps[kind + color]) return stamps[kind + color];
    const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), s = 40;
    c.width = c.height = s * 2.2;
    x.translate(s * 1.1, s * 1.1);
    x.strokeStyle = color;
    x.lineWidth = s * 0.22;
    x.lineCap = x.lineJoin = "round";
    if (kind === "zig") for (let i = 0; i < 5; i++) x.lineTo((i - 2) * s * 0.45, (i % 2 ? -1 : 1) * s * 0.35);
    else if (kind === "curl") for (let i = 0; i < 16; i++) x.lineTo(Math.cos(i * 0.7) * s * i * 0.05, Math.sin(i * 0.7) * s * i * 0.05);
    else for (let i = 0; i <= 5; i++) x.lineTo(Math.cos(i * 2.513) * s * 0.7, Math.sin(i * 2.513) * s * 0.7);
    x.stroke();
    return (stamps[kind + color] = c);
  }
  for (const color of CRAYONS) for (const kind of ["star", "zig", "curl"]) scribble(kind, color); // ready before the first celebration
  function drawBit(b) {
    const s = b.size, k = b.t / b.life;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
    ctx.strokeStyle = ctx.fillStyle = b.color;
    ctx.lineWidth = Math.max(2.5, s * 0.22);
    ctx.rotate(b.kind === "dash" ? Math.atan2(b.vy, b.vx) : b.rot);
    ctx.beginPath();
    if (b.kind === "dash") ctx.moveTo(-s, 0), ctx.lineTo(s * 0.4, 0);
    else if (b.kind === "dot") ctx.arc(0, 0, s * 0.22, 0, 7);
    else if (b.kind === "drop") ctx.arc(0, 0, s * 0.5 * (1 - k * 0.6), 0, 7);
    else if (b.kind === "puff") ctx.arc(0, 0, s * (0.4 + k), 0.4, 5.6);
    else return ctx.drawImage(scribble(b.kind, b.color), -s * 1.1, -s * 1.1, s * 2.2, s * 2.2), ctx.restore();
    b.kind === "dot" || b.kind === "drop" ? ctx.fill() : ctx.stroke();
    ctx.restore();
  }

  // One drop of colour on its way to the meter.
  function drawDrop(d) {
    if (d.t < 0.12) return;
    const to = boss && !boss.out ? boss : meterAt(), k = d.t * d.t * (3 - 2 * d.t), u = 1 - k;
    const x = u * u * d.x + 2 * u * k * ((d.x + to.x) / 2 + d.bend) + k * k * to.x, y = u * u * d.y + 2 * u * k * ((d.y + to.y) / 2) + k * k * to.y;
    ctx.beginPath();
    ctx.arc(x, y, 9 + 4 * u, 0, 7);
    ctx.fillStyle = d.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.fill();
    ctx.stroke();
  }
  // Crayon flames along the bottom, taller towards both sides so the pile stays clear.
  function drawFlames() {
    const boil = Math.floor(now * 9), tongue = (x, y, w, h) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(-w, 6);
      ctx.quadraticCurveTo(-w * 1.05, -h * 0.45, w * 0.15, -h);
      ctx.quadraticCurveTo(w * 0.1, -h * 0.6, w * 0.45, -h * 0.55);
      ctx.quadraticCurveTo(w * 1.1, -h * 0.25, w, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    for (const [color, size, line] of [["#d9431f", 1, 4.5], ["#ef7d22", 0.72, 0], ["#fbcf5b", 0.42, 0]]) {
      ctx.fillStyle = color;
      ctx.strokeStyle = line ? INK : color;
      ctx.lineWidth = line || 1;
      const lick = (i) => (0.75 + 0.25 * Math.sin(i * 2.7 + boil * 1.9)) * flames * size;
      for (let i = 0; i <= 10; i++) tongue((W * i) / 10, H + 2, W / 15, H * (0.08 + 0.17 * Math.abs(i / 5 - 1) ** 2.5) * lick(i) + 1);
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = ctx.lineJoin = "round";
    if (!level) return;
    if (!calm) ctx.translate(Math.sin(now * 83) * shake, Math.cos(now * 71) * shake * 0.7);

    if (cam.z > 1.002) {
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.z, cam.z);
      ctx.translate(-cam.x, -cam.y);
    }
    paint.draw(ctx);
    if (flames > 0.03) drawFlames();

    // Floor: one shaky line and a scribbled shadow.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) ctx.lineTo(W * (0.04 + 0.046 * i), floor + 6 + Math.sin(i * 1.9) * 2.5);
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) ctx.lineTo(W * (0.14 + 0.028 * i), floor + 13 + (i % 2) * 12);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (party) drawParty();
    if (boss) drawBoss();

    const resting = order.filter((a) => !a.fly && !a.front && !a.inside && !a.absent);
    const tied = resting.filter((a) => a.m.heldBy && inAir(a) && !a.slide && game.here.has(a.m.heldBy));
    for (const a of tied) ropes.hanger(a, actors.get(a.m.heldBy));
    for (const a of actors.values()) if (a.m.trait === "swinger" && !a.fly && !a.cut && !a.dropTime) ropes.swinger(a);
    const gates = portals();
    resting.forEach((a, i) => {
      const gate = gates.find((g) => g.a === a);
      if (gate) drawPortal(a, gate.art, 1.42, 1);
      drawMonster(a);
      // Pairs whose real "over" is not what the paint order shows.
      for (const b of resting.slice(0, i + 1)) {
        const landed = !a.dropTime && !b.dropTime && game.here.has(a.m.id) && game.here.has(b.m.id);
        if (a !== b && landed && covers(b, a)) hug(b, a);
      }
      // A nose waits until its target is painted, if the target is still there and comes later.
      for (const n of resting.slice(0, i + 1)) {
        if (!hasNose(n)) continue;
        const t = resting.indexOf(actors.get(aim(n)));
        if (Math.max(t, resting.indexOf(n)) === i) drawNose(n);
      }
    });
    for (const a of tied) { const h = actors.get(a.m.heldBy); ropes.grip({ x: h.x, y: h.y, ox: h.ox, oy: h.oy, grow: h.grow, color: art[h.m.look].color }); }
    for (const a of actors.values()) {
      const b = a.m.pulls && actors.get(a.m.pulls);
      if (b && !a.out && !b.out && !a.inside && !b.inside && !a.absent && !b.absent && !a.dropTime && !b.dropTime && (a.fly || !b.fly)) ropes.train(a, b);
    }
    gates.forEach(drawLanding);
    resting.forEach(nextPlace);
    for (const a of resting) if (a.m.trait === "swinger" && !a.dropTime && game.here.has(a.m.swingTarget) && game.status === "playing" && now > settled) ropes.preview(a);
    for (const a of resting) {
      if (a.shown === 1) scribbleRing(a.x, a.y, RADIUS * PUFF * unit, "#c02f2f", 3, [9, 9]);
      if (a.m.trait === "swallower" && !a.dropTime && game.status === "playing" && now > settled) {
        const meal = nextMeal(game, a.m.id);
        if (meal) suction(a, actors.get(meal));
      }
      if (a.blame) { // "I am the one on top of it"
        scribbleRing(a.x, a.y, radius(a) * 1.08, PAPER, 11);
        scribbleRing(a.x, a.y, radius(a) * 1.08, "#d23f5f", 6);
      }
    }
    const flying = order.filter((a) => (a.fly || a.front) && !a.out);
    flying.forEach((a) => { drawMonster(a); if (hasNose(a)) drawNose(a); });
    for (const b of blasts) { // the edge of an explosion
      ctx.globalAlpha = 1 - b.t;
      scribbleRing(b.x, b.y, b.r * (0.3 + 0.9 * Math.sqrt(b.t)), "#ef7d22", 16 * (1 - b.t) + 2);
      scribbleRing(b.x, b.y, b.r * (0.2 + 0.75 * Math.sqrt(b.t)), "#fbcf5b", 9 * (1 - b.t) + 2);
      ctx.globalAlpha = 1;
    }
    for (const l of slashes) {
      const d = Math.atan2(l.y1 - l.y0, l.x1 - l.x0), len = unit * (0.5 + l.t);
      limb([l.x - Math.cos(d) * len, l.y - Math.sin(d) * len, l.x, l.y, l.x + Math.cos(d) * len, l.y + Math.sin(d) * len], "#fffaf0", 9 * (1 - l.t));
    }
    if (rare) drawRare();
    for (const a of actors.values()) {
      const b = actors.get(a.m.stuckTo);
      if (b && game.status !== "full" && a.m.id < b.m.id && !a.out && !a.suck && !a.dropTime && !b.dropTime) holdHands(a, b);
    }
    // Sleepy z's.
    ctx.fillStyle = INK;
    resting.forEach((a) => {
      const t = (now * 0.35 + a.phase) % 3;
      if (t > 1 || a.dropTime || a.absent || a.faceUntil > now || !game.here.has(a.m.id) || game.status !== "playing") return;
      ctx.globalAlpha = Math.sin(t * 3.14) * 0.8;
      ctx.font = `700 ${14 + t * 12}px 'Marker Felt', 'Chalkboard SE', 'Comic Sans MS', sans-serif`;
      ctx.fillText("z", a.x + radius(a) * 0.5 + Math.sin(t * 6) * 5, a.y - radius(a) * 0.7 - t * 34);
    });
    ctx.globalAlpha = 1;
    if (hinted && game.here.has(hinted)) {
      const a = actors.get(hinted);
      scribbleRing(a.x, a.y, radius(a) * (1.15 + Math.sin(now * 7) * 0.06), "#fff", 11);
      scribbleRing(a.x, a.y, radius(a) * (1.15 + Math.sin(now * 7) * 0.06), "#d23f5f", 6);
    }
    if (finger && game.here.has(finger) && now > settled) drawFinger(actors.get(finger));
    bits.forEach(drawBit);
    drops.forEach(drawDrop);
    drawTally();
  }

  // The drawn state follows the animation: a swelling that has not been shown yet is not drawn as "over".
  function covers(b, a) {
    if (a.m.heldBy && !a.spot) return false; // on a rope: held, not covered
    const real = placeOf(game, b.m.id);
    if (real ? real !== b.spot : b.spot) return false; // it has not got there yet, or is still on its way back
    if ((isInflated(game, b.m.id) || game.eaten[b.m.id]) && !b.swollen && !a.m.coveredBy.includes(b.m.id)) return false;
    return coverersOf(game, a.m.id).includes(b.m.id);
  }

  // ---- the boss ----
  function stepBoss(dt) {
    boss.enter = Math.max(0, boss.enter - dt);
    boss.hurt = Math.max(0, boss.hurt - dt);
    boss.laugh = Math.max(0, boss.laugh - dt);
    boss.sqv += (-300 * boss.sq - 13 * boss.sqv) * dt;
    boss.sq += boss.sqv * dt;
    if (boss.out) boss.out += dt;
  }
  function drawBoss() {
    const b = boss, k = b.enter / 0.5, s = b.size / 190, sway = Math.sin(now * 1.3) * 5;
    if (b.out > 1.2 || !art[b.art]) return;
    ctx.save();
    ctx.translate(b.x + sway + (b.hurt ? Math.sin(now * 75) * 7 : 0), b.y + b.size * 0.42 - k * k * H * 0.5);
    if (b.out) { ctx.translate(0, b.out ** 2 * H * 0.9 - b.out * H * 0.35); ctx.rotate(b.out * 7); ctx.scale(1 - b.out * 0.5, 1 - b.out * 0.5); }
    ctx.rotate(Math.sin(now * 1.3) * 0.03 + (b.laugh ? Math.sin(now * 30) * 0.05 : 0));
    const sq = Math.max(-0.3, Math.min(0.3, b.sq)) + Math.sin(now * 2.2) * 0.015;
    ctx.scale(s * (1 + sq * 0.7), s * (1 - sq));
    ctx.translate(0, -92);
    ctx.globalAlpha = 0.4;
    ctx.translate(3, 12);
    pic(b.art, "cast");
    ctx.translate(-3, -12);
    ctx.globalAlpha = 1;
    pic(b.art, "rim");
    pic(b.art);
    if (b.hurt > 0.25) { ctx.globalAlpha = 0.65; pic(b.art, "rim"); ctx.globalAlpha = 1; } // a white flash
    ctx.restore();
    // How many presses until it throws again: that many monsters' heads are still in its hands.
    if (!throwsLeft(game) || game.status !== "playing" || b.out) return;
    const left = game.boss.every - game.boss.turns;
    for (let i = 0; i < game.boss.every; i++) {
      const x = b.x + b.size * 0.68 + (i % 2) * 6, y = b.y + b.size * 0.3 - i * 23;
      ctx.beginPath();
      ctx.arc(x, y + (i < left ? Math.sin(now * 3 + i) * 2 : 0), 10, 0, 7);
      ctx.fillStyle = i < left ? (left === 1 ? "#f58a4e" : "#fff3d6") : "#2b243022";
      ctx.fill();
      if (i < left) { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke(); }
    }
    if (left === 1) { // its arm is up: the next ones are coming
      ctx.font = "900 34px 'Marker Felt', 'Chalkboard SE', 'Comic Sans MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#d23f5f";
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 8;
      ctx.strokeText("!", b.x + b.size * 0.68 + 3, b.y - 8 + Math.sin(now * 9) * 3);
      ctx.fillText("!", b.x + b.size * 0.68 + 3, b.y - 8 + Math.sin(now * 9) * 3);
    }
  }

  // ---- a rare visitor: peeks in beside the pile and leaves after a few presses ----
  function seat(r) {
    const spots = [...level.monsters, ...level.monsters.flatMap(otherPlaces)].map(onPage), edge = 46;
    let best = null;
    for (let i = 0; i < 40; i++) {
      const p = { x: i % 2 ? edge : W - edge, y: 285 + (Math.max(0, floor - 40 - 285) * Math.floor(i / 2)) / 19 };
      const room = Math.min(...spots.map((s) => Math.hypot(s.x - p.x, s.y - p.y)));
      if (!best || room > best.room) best = { ...p, room };
    }
    r.x = best.x;
    r.y = best.y;
    r.r = Math.max(27, Math.min(40, best.room - unit * RADIUS - 4));
  }
  function visit(name, presses) {
    fetchArt(name);
    rare = { art: name, left: presses, x: 0, y: 0, r: 34, t: 0, leaving: 0, caught: 0 };
    seat(rare);
    sound("inhale", 3);
  }
  const visitor = (left) => { if (!rare || rare.caught || rare.leaving) return; if (left > 0) rare.left = left; else { rare.leaving = 0.001; sound("stir"); } };
  function pickRare(x, y) {
    return !!rare && !rare.leaving && !rare.caught && rare.t > 0.2 && Math.hypot(x - rare.x, y - rare.y) < rare.r + 12;
  }
  function catchRare() {
    rare.caught = 0.001;
    shake = 9;
    freeze = 0.06;
    burst(rare.x, rare.y, 26, (i) => { const d = rand(0, 6.3), v = rand(200, 700); return { kind: ["star", "curl"][i % 2], vx: Math.cos(d) * v, vy: Math.sin(d) * v, size: rand(12, 26), color: CRAYONS[i % CRAYONS.length] }; });
  }
  function stepRare(dt) {
    rare.t += dt;
    if (rare.leaving) rare.leaving += dt;
    if (rare.caught) rare.caught += dt;
    if (rare.leaving > 0.7) rare = null;
  }
  function drawRare() {
    const r = rare, a = art[r.art], pop = Math.min(1, r.t / 0.35);
    if (!a) return;
    const grow = (1 + 0.35 * Math.sin(pop * 3.14)) * pop, side = r.x < W / 2 ? -1 : 1;
    let { x, y } = r;
    let s = (r.r / 110) * grow;
    y += Math.sin(now * 3) * 5;
    if (r.leaving) { x += side * r.leaving ** 2 * W; y -= r.leaving * 120; }
    if (r.caught) { // shrinks into the corner and stays there until the level is won
      const k = Math.min(1, r.caught / 0.45), e = k * k * (3 - 2 * k);
      x += (24 - x) * e;
      y += (132 - y) * e;
      s *= 1 - e * 0.55;
    }
    if (!r.caught && !r.leaving) {
      for (let i = 0; i < 8; i++) { // sun rays: this one is special
        const d = i * 0.785 + now * 0.7, r0 = r.r * 1.12, r1 = r.r * (1.36 + 0.1 * Math.sin(now * 6 + i * 2));
        limb([x + Math.cos(d) * r0, y + Math.sin(d) * r0, x + Math.cos(d) * r0, y + Math.sin(d) * r0, x + Math.cos(d) * r1, y + Math.sin(d) * r1], "#fbcf5b", 4);
      }
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(now * 4) * 0.12 + r.leaving * 5 * side);
    ctx.scale(s, s);
    pic(r.art, "rim");
    pic(r.art);
    ctx.restore();
    if (r.caught || r.leaving) return;
    // Presses until it runs away.
    const bx = x - side * r.r * 0.8, by = y - r.r * 0.85;
    ctx.beginPath();
    ctx.arc(bx, by, 14, 0, 7);
    ctx.fillStyle = r.left === 1 ? "#d23f5f" : PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = r.left === 1 ? "#fff" : INK;
    ctx.font = "900 19px 'Marker Felt', 'Chalkboard SE', 'Comic Sans MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(r.left, bx, by + 1);
  }

  // End of a level: a crayon scribbles a big sun behind the next button.
  function drawParty() {
    const cx = W / 2, cy = H * 0.42, R = Math.min(W, H) * 0.25;
    const n = Math.floor(Math.min(1, party.t / 0.55) * 150);
    ctx.strokeStyle = party.color;
    ctx.lineWidth = R * 0.13;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const t = i * 0.35, r = (R * i) / 150;
      ctx.lineTo(cx + Math.cos(t) * r + Math.sin(i * 1.7) * 4, cy + Math.sin(t) * r);
    }
    ctx.stroke();
    ctx.lineWidth = 9;
    const rays = Math.min(1, Math.max(0, (party.t - 0.4) / 0.25));
    for (let i = 0; i < 14 && rays; i++) {
      const t = (i / 14) * 6.283 + Math.sin(now * 1.5) * 0.06, r0 = R * 1.14, r1 = r0 + R * (i % 2 ? 0.2 : 0.34) * rays;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(t) * r0, cy + Math.sin(t) * r0);
      ctx.lineTo(cx + Math.cos(t + 0.05) * r1, cy + Math.sin(t + 0.05) * r1);
      ctx.stroke();
    }
  }

  let before = performance.now();
  function frame(time) {
    let dt = Math.min(0.034, Math.max(0, (time - before) / 1000));
    before = time;
    // The camera runs on real time, the pile on slowed time.
    cam.z += ((cam.hold > 0 ? 1.32 : 1) - cam.z) * Math.min(1, dt * (cam.hold > 0 ? 7 : 14));
    if (freeze > 0) { freeze -= dt; dt = 0; }
    else if (cam.hold > 0) { cam.hold -= dt; dt *= 0.14; }
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setLevel, resume, pick, cut, visit, visitor, pickRare, catchRare, squash, play, gag, celebrate, cheer, ignite, stir, after: at,
    burning: (on) => { hot = on; },
    idle: () => !finger, // the tutorial finger is already showing the way
    point: (id) => { finger = id; },
    hint: (id) => { hinted = id; squash(id, 4); },
    position: (id) => { const a = actors.get(id); return { x: a.x, y: a.y, r: radius(a) }; },
  };
}
