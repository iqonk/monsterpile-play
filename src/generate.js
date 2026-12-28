// Makes random piles. Used by the endless mode (live, on the phone) and by the tools.
import { createGame, freeMonsters, press } from "./rules.js";
import { relationsOf } from "./geometry.js";
import { difficulty, fewestMoves } from "./solver.js";

const COL = 1.3, ROW = 0.62;
export const LOOKS = 8;
const OWN_LOOK = ["bomb", "frog", "mimic"]; // these are known by their whole body, not by a part

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const idOf = (i) => (i < 26 ? "" : "a") + String.fromCharCode(97 + (i % 26));

// Fills coveredBy / neighbors / inflateCovers / bigCovers from the positions.
export function link(level) {
  const { relations, problems } = relationsOf(level.monsters);
  for (const m of level.monsters) {
    const r = relations.get(m.id);
    m.coveredBy = r.coveredBy;
    m.neighbors = r.neighbors;
    if (m.trait === "inflater") m.inflateCovers = r.inflateCovers;
    if (m.trait === "swallower") m.bigCovers = r.bigCovers;
    if (m.portal) Object.assign(m.portal, r.portal);
    if (m.fall) Object.assign(m.fall, r.fall);
    m.hops?.forEach((h, i) => Object.assign(h, r.hops[i]));
  }
  return problems;
}

// chains: [4, 3] = a row of four sneezers and a row of three, each sneezing at the next one.
// portals: how many monsters stand on a portal. trains: [3] = a rope that pulls three in a row.
// hangers: monsters on a rope that somebody in the pile holds. swingers: monsters on a rope the player cuts.
// waves: [2, 2] = the boss throws two monsters, and later two more.
export function propose({ count, traits = {}, hugs = 0, chains = [], portals = 0, trains = [], hangers = 0, swingers = 0, waves = [] }, rand) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  // Grow a pile upwards: a cell above the floor needs something under it.
  const width = count > 15 ? 5 : count > 9 ? 4 : 3;
  const cells = [];
  for (let row = 0; row < 10; row++) {
    for (let c = 0; c < width - (row % 2); c++) cells.push({ row, x: (c + (row % 2) / 2) * COL });
  }
  const taken = [];
  while (taken.length < count) {
    const open = cells.filter((c) =>
      !taken.includes(c) && (c.row === 0 || taken.some((t) => t.row === c.row - 1 && Math.abs(t.x - c.x) < COL * 0.6))
    );
    const low = open.filter((c) => c.row <= Math.min(...open.map((o) => o.row)) + 1);
    taken.push(pick(low));
  }
  const monsters = taken
    .map((c) => ({ c, z: c.row + rand() * 1.8 }))
    .sort((a, b) => a.z - b.z)
    .map(({ c }, layer) => ({ x: +c.x.toFixed(2), y: +(c.row * ROW).toFixed(2), layer }))
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map((m, i) => ({ id: idOf(i), trait: "normal", look: "", ...m }));

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let i = 0; i < hugs; i++) {
    const a = pick(monsters), b = pick(monsters.filter((m) => m !== a && dist(m, a) < 1));
    if (!b) return null;
    a.layer = b.layer;
  }
  const plain = () => monsters.filter((m) => m.trait === "normal");
  const targeted = new Set();
  for (const length of chains) {
    let at = pick(plain());
    for (let i = 0; i < length; i++) {
      const next = at && pick(plain().filter((o) => o !== at && !targeted.has(o) && dist(o, at) < 1.4));
      if (!next) return null;
      at.trait = "sneezer";
      at.sneezeTarget = next.id;
      targeted.add(next);
      at = next;
    }
  }
  for (const [trait, n] of Object.entries(traits)) {
    for (let i = 0; i < n; i++) {
      const m = pick(plain());
      if (!m) return null;
      m.trait = trait;
      if (trait === "sneezer") {
        const target = pick(monsters.filter((o) => o !== m && o.sneezeTarget !== m.id && dist(o, m) < 1.4));
        if (!target) return null;
        m.sneezeTarget = target.id;
      } else if (trait === "sticky") {
        const mate = pick(plain().filter((o) => dist(o, m) > 1.2 && dist(o, m) < 2.7));
        if (!mate) return null;
        mate.trait = "sticky";
        mate.stuckTo = m.id;
        m.stuckTo = mate.id;
      } else if (trait === "inflater") {
        m.inflateAfter = 2 + Math.floor(rand() * Math.min(5, count - 4));
      } else if (trait === "lightSleeper") m.wakeAfter = 2;
      else if (trait === "mimic") {
        const target = pick(monsters.filter((o) => o !== m && dist(o, m) < 1.4));
        if (!target) return null;
        m.sneezeTarget = target.id;
      }
    }
  }
  for (const length of trains) {
    // Any monster can be tied behind another one, near or far, as long as the rope stays short enough to follow.
    let at = pick(plain());
    for (let i = 1; i < length; i++) {
      const next = at && pick(monsters.filter((o) => o !== at && !o.pulls && !o.pulled && ["normal", "sneezer"].includes(o.trait) && dist(o, at) > 1.2 && dist(o, at) < 3));
      if (!next) return null;
      at.pulls = next.id;
      at.pulled = next.pulled = true; // only while building
      at = next;
    }
  }
  if (monsters.some((m) => m.pulls && monsters.find((o) => o.id === m.pulls).pulls === m.id)) return null;
  for (const m of monsters) delete m.pulled;
  // An empty place on top of the pile, at least `away` from `m`.
  const spotsFor = (m, away) => cells.map((c) => ({ x: +c.x.toFixed(2), y: +(c.row * ROW).toFixed(2) }))
    .filter((c) => dist(c, m) > away && monsters.every((o) => dist(o, c) > 0.8) && monsters.some((o) => dist(o, c) < 1));
  for (const [i, m] of monsters.filter((o) => o.trait === "frog").entries()) {
    m.layer = 90 + i;
    m.hops = [];
    for (let k = 0; k < 2; k++) {
      const spot = pick(spotsFor(m, 0.8).filter((c) => m.hops.every((h) => dist(h, c) > 0.8)));
      if (!spot) return null;
      m.hops.push(spot);
    }
  }
  for (let i = 0; i < portals; i++) {
    const m = pick(monsters.filter((o) => !o.portal && !o.pulls && (o.trait === "normal" || o.trait === "sneezer")));
    const spots = m && spotsFor(m, 1.8);
    if (!spots?.length) return null;
    m.portal = pick(spots);
    if (m.trait === "sneezer") {
      const target = pick(monsters.filter((o) => o !== m && dist(o, m.portal) < 1.4));
      m.portal.sneezeTarget = target.id;
    }
  }
  if (waves.length) {
    const late = monsters.filter((m) => m.trait !== "frog").sort((a, b) => a.layer - b.layer).slice(-waves.reduce((a, b) => a + b, 0));
    if (late.some((m) => !["normal", "sneezer", "bomb"].includes(m.trait) || m.portal)) return null;
    waves.forEach((n, i) => late.splice(0, n).forEach((m) => { m.wave = i + 1; }));
    const waveOf = (id) => monsters.find((o) => o.id === id)?.wave ?? 0;
    if (monsters.some((m) => (m.sneezeTarget && waveOf(m.sneezeTarget) > (m.wave ?? 0)) || (m.pulls && waveOf(m.pulls) !== (m.wave ?? 0)))) return null;
  }
  // Ropes: these hang in the air above the pile.
  const top = Math.max(...monsters.map((m) => m.y)), wide = (width - 1) * COL, sleepers = [...monsters];
  for (let i = 0; i < hangers + swingers; i++) {
    const m = { id: idOf(monsters.length), trait: "normal", look: "", x: +(rand() * wide).toFixed(2), y: +(top + 1.45 + rand() * 0.2).toFixed(2), layer: 95 + i, coveredBy: [], neighbors: [] };
    if (monsters.some((o) => dist(o, m) < 1.35)) return null;
    if (i < hangers) {
      const holder = pick(sleepers.filter((o) => ["normal", "sneezer"].includes(o.trait) && !o.portal && !sleepers.some((s) => s.pulls === o.id) && !monsters.some((h) => h.heldBy === o.id)));
      const spot = pick(spotsFor(m, 1).filter((c) => sleepers.every((o) => (o.hops ?? []).every((h) => dist(h, c) > 1.5))));
      if (!holder || !spot) return null;
      m.heldBy = holder.id;
      m.fall = spot;
    } else {
      m.trait = "swinger";
      const target = pick(sleepers.filter((o) => !o.hops && Math.abs(o.x - m.x) > 1.2 && !monsters.some((s) => s.swingTarget === o.id)));
      if (!target) return null;
      m.swingTarget = target.id;
    }
    monsters.push(m);
  }
  for (const m of monsters) {
    if (OWN_LOOK.includes(m.trait)) { m.look = m.trait; continue; }
    const near = monsters.filter((o) => o.look && dist(o, m) < 1.4).map((o) => o.look);
    m.look = pick(Array.from({ length: LOOKS }, (_, i) => `blob${i + 1}`).filter((l) => !near.includes(l)));
  }
  const level = { hearts: 3, monsters };
  if (link(level).length) return null;
  for (const m of monsters.filter((m) => m.trait === "swallower")) {
    m.fullAfter = 3;
    m.eats = mealsAround(m, monsters, rand());
    if (m.eats.length < 3) return null;
  }
  return level;
}

// Everything beside or under it that is not on top of it, clockwise from a starting angle (0..1 of a turn).
export function mealsAround(m, monsters, start) {
  const turn = (o) => (Math.atan2(o.x - m.x, o.y - m.y) / (2 * Math.PI) - start + 2) % 1;
  return monsters.filter((o) => m.neighbors.includes(o.id) && !m.coveredBy.includes(o.id) && o.trait !== "swallower" && o.trait !== "frog")
    .sort((a, b) => turn(a) - turn(b)).map((o) => o.id);
}

// The later monsters are checked by playing without them: see `matters`.
const NEW = ["bomb", "frog", "mimic", "swinger"];
// Would the level be the same without what this trait does? Then the trait is only decoration.
export function matters(level, trait) {
  const { maxMoves: _, ...open } = structuredClone(level);
  for (const m of open.monsters) {
    if (trait === "train") delete m.pulls;
    else if (m.trait === trait) { m.trait = "normal"; delete m.hops; }
  }
  if (trait === "swinger") open.monsters.forEach((m) => { if (m.swingTarget) m.heldBy = undefined; });
  return fewestMoves(createGame(open)) > fewestMoves(createGame({ ...level, maxMoves: undefined }));
}

// Every special monster must matter: no trait that the player could treat as a normal monster.
export function traitsMatter(level) {
  const byId = new Map(level.monsters.map((m) => [m.id, m]));
  const hugging = (m) => m.coveredBy.some((c) => byId.get(c).coveredBy.includes(m.id));
  const targets = level.monsters.filter((m) => m.trait === "sneezer").map((m) => m.sneezeTarget);
  if (new Set(targets).size !== targets.length) return false;
  return level.monsters.every((m) =>
    m.trait === "bomb" ? m.neighbors.length > 2 : NEW.includes(m.trait) ? true : m.trait === "sneezer"
      ? level.maxMoves || hugging(byId.get(m.sneezeTarget)) || byId.get(m.sneezeTarget).trait === "sneezer"
      : m.trait === "normal" || m.trait === "sneezer" || m.coveredBy.length > 0 ||
        (m.trait === "sticky" && byId.get(m.stuckTo).coveredBy.length > 0)
  );
}

export function draw(level) {
  const mark = { normal: "o", sneezer: "S", sticky: "T", inflater: "P", lightSleeper: "L", swallower: "W", bomb: "B", frog: "F", mimic: "M", swinger: "V" };
  const rows = new Map();
  for (const m of level.monsters) {
    if (!rows.has(m.y)) rows.set(m.y, []);
    rows.get(m.y).push(m);
  }
  return [...rows.keys()].sort((a, b) => b - a).map((y) => {
    let line = "";
    for (const m of rows.get(y).sort((a, b) => a.x - b.x)) line = line.padEnd(Math.round(m.x / 0.65) * 5) + m.id + mark[m.trait] + m.layer;
    return line;
  }).join("\n");
}

// A wall of long sneeze rows: one press at the right end of each row clears everything.
export function snakes(cols, rows, most, rand) {
  const cell = (x, y) => y * cols + x;
  const free = new Set(Array.from({ length: cols * rows }, (_, i) => i));
  const near = (i) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [(i % cols) + dx, Math.floor(i / cols) + dy])
    .filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows).map(([x, y]) => cell(x, y)).filter((c) => free.has(c));
  const monsters = Array.from({ length: cols * rows }, (_, i) => ({
    id: idOf(i), trait: "normal", look: `blob${((i % cols) * 3 + Math.floor(i / cols) * 5) % LOOKS + 1}`,
    x: +((i % cols) * COL).toFixed(2), y: +(Math.floor(i / cols) * COL).toFixed(2), layer: 0,
  }));
  let rowsMade = 0;
  while (free.size) {
    if (++rowsMade > most) return null;
    // Start where there are fewest ways out, then keep to the tight side: that makes long rows.
    const tight = (list) => { const k = (c) => near(c).length + rand() * 0.9; return list.map((c) => [k(c), c]).sort((a, b) => a[0] - b[0])[0]?.[1]; };
    let at = tight([...free]), length = 1;
    free.delete(at);
    for (let next; (next = tight(near(at))) !== undefined; at = next, length++) {
      Object.assign(monsters[at], { trait: "sneezer", sneezeTarget: monsters[next].id });
      free.delete(next);
    }
    if (length < 3) return null;
  }
  const level = { hearts: 3, maxMoves: rowsMade, monsters };
  return link(level).length ? null : level;
}

// ---- endless mode ----
// Pile number at which something new shows up. Later piles mix everything that was already met.
export const ARRIVES = { sneezer: 1, swallower: 3, bomb: 4, sticky: 6, hanger: 7, portal: 9, boss: 10, train: 11, inflater: 12, frog: 14, lightSleeper: 16, mimic: 17, swinger: 19 };

// Every tenth pile is a boss. Its health comes from games that were really played: many quick random tries,
// and the best one that lost no heart sets the bar, so the pile can always be won.
const PRESSES = 7;
function bossPile(n, rand) {
  const hard = Math.min(n / 10, 5);
  for (;;) {
    const level = propose({ count: 11 + Math.min(3, Math.floor(hard)), chains: [3, 2], traits: { bomb: hard > 2 ? 2 : 1 }, swingers: hard > 1 ? 1 : 0, waves: [2, 2] }, rand);
    if (!level || !traitsMatter({ ...level, maxMoves: 1 })) continue;
    Object.assign(level, { maxMoves: PRESSES, boss: { health: 9999, every: hard > 2 ? 2 : 3 } });
    let top = 0;
    for (let i = 0; i < 150; i++) {
      const g = createGame(level);
      while (g.status === "playing") {
        const free = freeMonsters(g);
        press(g, free[Math.floor(rand() * free.length)]);
      }
      if (g.hearts === level.hearts) top = Math.max(top, 9999 - g.boss.left);
    }
    if (top < 12) continue;
    level.boss.health = Math.round(top * Math.min(0.92, 0.74 + hard * 0.04));
    return level;
  }
}

export function endlessPile(n, rand, now = () => Date.now()) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  if (n % 10 === 0) return bossPile(n, rand);
  const fresh = Object.keys(ARRIVES).find((t) => ARRIVES[t] === n);
  if (n % 5 === 3 && !fresh) {
    const [cols, rows, most] = n < 10 ? [3, 4, 2] : n < 25 ? [4, 4, 3] : [4, 5, 4];
    for (;;) {
      const level = snakes(cols, rows, most, rand);
      if (level) return { ...level, maxMoves: level.maxMoves + 1 };
    }
  }
  const giant = n % 5 === 0;
  const known = Object.keys(ARRIVES).filter((t) => t !== "sneezer" && t !== "boss" && ARRIVES[t] <= n);
  const kinds = giant ? 3 : n < 8 ? 1 : n < 18 ? 2 : 3;
  const top = fresh ? 0.7 : Math.max(0.06, 0.8 * 0.9 ** n), slack = n < 10 ? 2 : 1; // presses to spare: they become stars
  const began = now();
  let spare = null;
  for (;;) {
    const mix = new Set(fresh && fresh !== "sneezer" ? [fresh] : []);
    while (mix.size < Math.min(kinds, known.length)) mix.add(pick(known));
    const count = giant ? Math.min(13 + Math.floor(n / 5), 18) : Math.min(7 + Math.floor(n / 3), 13);
    const chains = giant ? [4, 3] : pick(count < 9 ? [[2], [2, 2], [3]] : count < 12 ? [[3, 2], [4], [2, 2]] : [[4, 2], [3, 3], [5]]);
    const one = (t) => mix.delete(t) ? 1 : 0;
    const extra = { portals: one("portal"), hangers: one("hanger"), swingers: one("swinger"), trains: one("train") ? [3] : [] };
    const level = propose({ count, chains, ...extra, traits: Object.fromEntries([...mix].map((t) => [t, 1])) }, rand);
    if (level) level.maxMoves = 1; // the sneezers only have to matter for the press limit
    if (!level || !traitsMatter(level)) continue;
    const fewest = fewestMoves(createGame({ ...level, maxMoves: undefined }));
    if (fewest === Infinity) continue;
    level.maxMoves = fewest + slack;
    const { winRate } = difficulty(createGame(level));
    if (winRate <= top) return level;
    // Taking too long for this phone: settle for the hardest one found so far.
    if (!spare || winRate < spare.winRate) spare = { level, winRate };
    if (now() - began > 1500) return spare.level;
  }
}
