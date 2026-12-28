// What the player sees must match the level data. This file defines "over" and "beside" in level units,
// and the tools use it to write coveredBy / neighbors / inflateCovers / bigCovers into the level files.
export const RADIUS = 0.62; // one monster, in level units
export const PUFF = 1.55; // how much bigger an inflater gets
export const GULP = [1, PUFF, 1.95]; // a swallower by number of meals; both big sizes cover the same monsters

// distance / (sum of radii). Between the pairs of limits the picture would be ambiguous, so it is rejected.
const COVER = 0.85, CLEAR = 0.97; // below COVER: visibly overlapping. above CLEAR: not overlapping
const NEAR = 1.15, FAR = 1.2; // below NEAR: neighbours

const ratio = (a, b, puff = 1) => Math.hypot(a.x - b.x, a.y - b.y) / (RADIUS * (puff + 1));

// Returns the relations the picture shows, plus anything ambiguous. Same layer + overlapping = they cover each other (a hug).
export function relationsOf(monsters) {
  const problems = [];
  const out = new Map(monsters.map((m) => [m.id, { coveredBy: [], neighbors: [], inflateCovers: [], bigCovers: [] }]));
  const inAir = (m) => m.heldBy || m.trait === "swinger";
  const all = monsters, air = all.filter(inAir);
  monsters = all.filter((m) => !inAir(m)); // whoever hangs on a rope touches nobody
  for (const a of monsters) {
    for (const b of monsters) {
      if (a === b) continue;
      const r = ratio(a, b);
      if (r > COVER && r < CLEAR) problems.push(`${a.id}/${b.id}: unclear overlap (${r.toFixed(2)})`);
      if (r > NEAR && r < FAR) problems.push(`${a.id}/${b.id}: unclear neighbours (${r.toFixed(2)})`);
      if (r <= COVER && b.layer >= a.layer) out.get(a.id).coveredBy.push(b.id);
      if (r <= NEAR) out.get(a.id).neighbors.push(b.id);
      if (a.trait === "inflater") {
        const p = ratio(a, b, PUFF);
        if (p > COVER && p < CLEAR) problems.push(`${a.id}/${b.id}: unclear overlap after inflating (${p.toFixed(2)})`);
        if (p <= COVER) out.get(a.id).inflateCovers.push(b.id);
      }
      if (a.trait === "swallower") {
        for (const size of GULP.slice(1)) {
          const p = ratio(a, b, size);
          if (p > COVER && p < CLEAR) problems.push(`${a.id}/${b.id}: unclear overlap after eating (${p.toFixed(2)})`);
        }
        // It cannot swell over (or eat) what already sits on top of it.
        if (ratio(a, b, PUFF) <= COVER && !(r <= COVER && b.layer >= a.layer)) out.get(a.id).bigCovers.push(b.id);
      }
    }
  }
  // Every other place a monster can get to: behind its portal, under its rope, or the next hops of a frog.
  const landings = all.flatMap((m) => (m.portal ? [["portal", m.portal]] : m.fall ? [["fall", m.fall]] : (m.hops ?? []).map((h, i) => [i, h])).map(([where, at]) => ({ id: m.id, where, layer: Infinity, ...at })));
  for (const spot of landings) {
    const rel = out.get(spot.id), here = { covers: [], neighbors: [] };
    if (typeof spot.where === "number") (rel.hops ??= [])[spot.where] = here;
    else rel[spot.where] = here;
    for (const b of monsters) {
      if (b.id === spot.id) continue;
      const r = ratio(spot, b), bad = (why) => problems.push(`${spot.id}/${b.id}: ${why} at the other place (${r.toFixed(2)})`);
      if ((r > COVER && r < CLEAR) || (r > NEAR && r < FAR)) bad("unclear");
      if (r < 0.6) bad("hides it completely");
      if (r <= COVER) here.covers.push(b.id);
      if (r <= NEAR) here.neighbors.push(b.id);
      const sizes = b.trait === "swallower" ? GULP.slice(1) : b.trait === "inflater" ? [PUFF] : [];
      if (r > COVER && (sizes.some((p) => ratio(spot, b, p) < CLEAR) || (b.trait === "swallower" && r <= NEAR))) bad("touches a growing monster");
    }
    for (const other of landings) if (other.id !== spot.id && ratio(other, spot) < FAR) problems.push(`${spot.id}/${other.id}: landings touch`);
    for (const m of monsters) if (m.id !== spot.id && traitHidden(m, [m, spot, ...monsters.filter((o) => o.id === m.sneezeTarget)])) problems.push(`${spot.id} lands on the ${m.trait} part of ${m.id}`);
  }
  for (const a of air) {
    for (const b of [...all, ...landings]) {
      const grown = b.trait === "swallower" ? GULP[2] : b.trait === "inflater" ? PUFF : 1;
      if (b.id !== a.id && ratio(a, b, grown) < 1.04) problems.push(`${a.id}/${b.id}: hangs in front of it`);
    }
  }
  // A frog always sits on top, also in its first place.
  for (const f of monsters.filter((m) => m.trait === "frog")) if (out.get(f.id).coveredBy.length) problems.push(`${f.id}: a frog must be on top`);
  for (const m of monsters) if (traitHidden(m, monsters)) problems.push(`${m.id}: its ${m.trait} part is hidden`);
  return { relations: out, problems };
}

// The part that tells the player the trait (nose, belly number, one ear) must not be under another monster.
function traitHidden(m, monsters) {
  const over = monsters.filter((o) => o !== m && o.layer >= m.layer);
  const under = (dx, dy, list) => list.some((o) => Math.hypot(m.x + dx - o.x, m.y + dy - o.y) < RADIUS);
  if (m.trait === "swallower") return under(0, -0.2, over) || over.some((o) => o.layer === m.layer && ratio(m, o) <= COVER);
  if (m.trait === "inflater") return under(0, -0.28, over) || over.some((o) => o.layer === m.layer && ratio(m, o) <= COVER);
  if (m.trait === "bomb") return under(0, -0.1, over);
  if (m.trait === "lightSleeper") return under(-0.6, 0.6, over) && under(0.6, 0.6, over);
  if (m.trait === "sneezer" || m.trait === "mimic") {
    const t = monsters.find((o) => o.id === m.sneezeTarget);
    const d = Math.hypot(t.x - m.x, t.y - m.y);
    return under(((t.x - m.x) / d) * 0.5, ((t.y - m.y) / d) * 0.5, over.filter((o) => o !== t));
  }
  return false;
}
