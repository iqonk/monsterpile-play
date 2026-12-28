// Pure game rules (BRIEF.md sections 3 and 4). No drawing, no timers.
// press() mutates the state and returns the list of events, in the order they happened.

export function createGame(level) {
  return {
    byId: new Map(level.monsters.map((m) => [m.id, m])),
    here: new Set(level.monsters.filter((m) => !m.wave).map((m) => m.id)), // `wave`: a boss throws it in later
    hearts: level.hearts,
    moves: 0,
    wakes: {}, // light sleeper id -> neighbours that left since it last fell asleep
    jumped: {}, // id -> true once it went through its portal; it then sits on top of its landing place
    fell: {}, // id -> true once nobody holds its rope any more; it then sits on top of its landing place
    eaten: {}, // swallower id -> how many times it has eaten
    last: "normal", // the trait of the last monster that was pressed away: what a mimic copies
    boss: level.boss ? { left: level.boss.health, every: level.boss.every, turns: 0, wave: 0 } : null,
    maxMoves: level.maxMoves ?? Infinity, // optional: how many correct presses the player has
    status: "playing", // playing | won | lost | full | spent | stuck
  };
}

export const cloneGame = (g) => ({
  ...g, here: new Set(g.here), wakes: { ...g.wakes }, eaten: { ...g.eaten }, jumped: { ...g.jumped }, fell: { ...g.fell }, boss: g.boss && { ...g.boss },
});

export const movesLeft = (g) => g.maxMoves - g.moves;
export const inflateLeft = (g, id) => Math.max(0, g.byId.get(id).inflateAfter - g.moves);
export const isInflated = (g, id) => g.byId.get(id).trait === "inflater" && inflateLeft(g, id) === 0;

const AIR = { covers: [], neighbors: [] };
// Where a frog sits after this many moves: null = its first place, otherwise one of its `hops`. It goes round and round.
export const frogPlace = (m, moves) => m.hops[(moves % (m.hops.length + 1)) - 1] ?? null;
// The place a monster is in now, when that is not where the level put it: behind a portal, on a rope, fallen from it, or after a hop.
export function placeOf(g, id) {
  const m = g.byId.get(id);
  if (g.jumped[id]) return m.portal;
  if (m.heldBy) return g.fell[id] ? m.fall : AIR;
  if (m.trait === "swinger") return AIR;
  return m.trait === "frog" ? frogPlace(m, g.moves) : null;
}
// Is `b` touching `a` right now? The data lists it for the first places and for every other place.
function beside(g, a, b) {
  const pa = placeOf(g, a), pb = placeOf(g, b);
  if (pa) return !pb && pa.neighbors.includes(b);
  return pb ? pb.neighbors.includes(a) : g.byId.get(a).neighbors.includes(b);
}

// Who a swallower eats after the next correct press. `eats` goes round it like a clock.
export const nextMeal = (g, id) => g.byId.get(id).eats.find((e) => g.here.has(e) && !placeOf(g, e));
const swellsOver = (g, big, id) => {
  const m = g.byId.get(big);
  return (isInflated(g, big) && m.inflateCovers.includes(id)) || (g.eaten[big] > 0 && m.bigCovers.includes(id));
};

// Monsters still in the pile that cover `id`, including the ones that swelled over it.
export function coverersOf(g, id) {
  const m = g.byId.get(id);
  if (m.heldBy && !g.fell[id]) return [m.heldBy]; // out of reach until the one who holds the rope leaves
  if (placeOf(g, id) || m.trait === "frog") return []; // always on top
  const list = m.coveredBy.filter((c) => g.here.has(c) && !placeOf(g, c));
  for (const other of g.here) {
    if (other !== id && !list.includes(other) && (placeOf(g, other)?.covers.includes(id) || swellsOver(g, other, id))) list.push(other);
  }
  return list;
}

export function isFree(g, id) {
  if (!g.here.has(id)) return false;
  const mate = g.byId.get(id).stuckTo;
  if (!mate) return coverersOf(g, id).length === 0;
  // A stuck pair may cover each other; only a third monster blocks them.
  return coverersOf(g, id).every((c) => c === mate) && coverersOf(g, mate).every((c) => c === id);
}

// Behind the portal a sneezer has a new neighbour in front of its nose.
export const sneezeTargetOf = (g, id) => {
  const m = g.byId.get(id);
  return g.jumped[id] ? m.portal.sneezeTarget : m.sneezeTarget;
};

export const freeMonsters = (g) => [...g.here].filter((id) => isFree(g, id));

const copied = (trait) => (trait === "sneezer" || trait === "bomb" ? trait : "normal");
// How a monster behaves when it leaves: a mimic does what the last pressed monster did.
export const actsAs = (g, id) => { const { trait } = g.byId.get(id); return trait === "mimic" ? g.last : trait; };

// `first` leaves, and everything that sets off. Returns who left, in order.
function fly(g, first, events, by, acts) {
  const gone = [], act = {}; // act: how each one behaves on its way out
  const leave = (who, why, step, like) => {
    if (!g.here.has(who)) return;
    const { trait, stuckTo, pulls } = g.byId.get(who);
    act[who] = trait === "mimic" ? like : trait;
    g.here.delete(who);
    gone.push(who);
    events.push({ type: "exit", id: who, by: why, step });
    if (stuckTo) leave(stuckTo, "stuck", step, "normal");
    if (pulls) leave(pulls, "pull", step, "normal"); // a rope drags the next one out, covered or not
  };
  leave(first, by, 0, acts);

  // Every sneezer, bomb and swinging monster that left sets off others; that may chain. A missing target wastes it.
  let step = 0;
  for (let i = 0; i < gone.length; i++) {
    const m = g.byId.get(gone[i]), kind = act[m.id];
    if (kind === "sneezer" || kind === "swinger") {
      const target = kind === "sneezer" ? sneezeTargetOf(g, m.id) : m.swingTarget;
      const hit = g.here.has(target) && !placeOf(g, target);
      events.push({ type: kind === "sneezer" ? "sneeze" : "swing", id: m.id, target, hit, step: ++step });
      if (hit) leave(target, kind === "sneezer" ? "sneeze" : "swing", step, copied(kind));
    } else if (kind === "bomb") {
      const targets = [...g.here].filter((id) => beside(g, m.id, id));
      events.push({ type: "boom", id: m.id, targets, step: ++step });
      for (const id of targets) leave(id, "boom", step, "bomb");
    }
  }
  return gone;
}

// Whoever hung from somebody that is gone drops onto the pile.
function drop(g, events) {
  for (const id of g.here) {
    const { heldBy } = g.byId.get(id);
    if (!heldBy || g.fell[id] || g.here.has(heldBy)) continue;
    g.fell[id] = true;
    events.push({ type: "fall", id });
  }
}

// One monster alone scratches a boss, a chain hurts it much more.
export const damageOf = (flew) => (flew ? flew * 2 - 1 : 0);
function hitBoss(g, flew, events) {
  if (!g.boss || !flew) return;
  const damage = damageOf(flew);
  g.boss.left = Math.max(0, g.boss.left - damage);
  events.push({ type: "hit", damage, left: g.boss.left });
}

const wavesOf = (g) => Math.max(0, ...[...g.byId.values()].map((m) => m.wave ?? 0));
export const throwsLeft = (g) => wavesOf(g) - g.boss.wave;
function throwNext(g, events) {
  const wave = ++g.boss.wave;
  g.boss.turns = 0;
  const ids = [...g.byId.values()].filter((m) => m.wave === wave).map((m) => m.id);
  for (const id of ids) g.here.add(id);
  events.push({ type: "throw", ids });
}

export function press(g, id) {
  if (g.status !== "playing" || !g.here.has(id)) return [];
  const events = [];
  if (!isFree(g, id)) {
    events.push({ type: "blocked", id, by: coverersOf(g, id) });
    events.push({ type: "heart", id, left: --g.hearts });
    if (g.hearts <= 0) finish(g, "lost", events);
    return events;
  }
  // Who was beside each light sleeper before anything moved.
  const before = sleepers(g);
  let gone = [id];
  if (g.byId.get(id).portal && !g.jumped[id]) { // the first press on a portal only moves it to the other side
    g.jumped[id] = true;
    events.push({ type: "jump", id });
  } else {
    const acts = actsAs(g, id);
    gone = fly(g, id, events, "press", acts);
    g.last = copied(acts);
  }
  return endOfMove(g, gone, before, events);
}

// Costs a press and moves the world on, but nobody leaves: that is the price of catching a rare visitor.
export function pass(g) {
  return g.status === "playing" ? endOfMove(g, [], sleepers(g), []) : [];
}

// Bought help: any monster leaves, covered or not. It is not a move, so no counter goes down and nobody eats.
export function rocket(g, id) {
  if (g.status !== "playing" || !g.here.has(id)) return [];
  const events = [], gone = fly(g, id, events, "rocket", actsAs(g, id));
  drop(g, events);
  hitBoss(g, gone.length, events);
  if (g.boss?.left > 0 && !g.here.size && throwsLeft(g)) throwNext(g, events);
  verdict(g, false, events);
  return events;
}
// Bought help: one more press, also after the last one was used up.
export function extraPress(g) {
  g.maxMoves++;
  if (g.status === "spent") g.status = "playing";
}

const sleepers = (g) => [...g.here].filter((id) => g.byId.get(id).trait === "lightSleeper")
  .map((id) => ({ id, near: [...g.here].filter((o) => o !== id && beside(g, id, o)) }));

function endOfMove(g, gone, before, events) {
  g.moves++;
  // A swallower still in the pile eats one monster (a stuck mate is dragged in too) and grows.
  // What it ate leaves with it. Full = the level is lost.
  let full = false;
  const flew = gone.filter((id) => !g.here.has(id)).length;
  gone = [...gone];
  for (const wid of [...g.here]) {
    const m = g.byId.get(wid);
    if (m.trait !== "swallower" || !g.here.has(wid)) continue;
    const first = nextMeal(g, wid);
    if (!first) continue;
    const meal = [first, g.byId.get(first).stuckTo].filter((id) => id && g.here.delete(id));
    gone.push(...meal);
    g.eaten[wid] = (g.eaten[wid] ?? 0) + 1;
    events.push({ type: "eat", id: wid, meal, size: g.eaten[wid] });
    if (g.eaten[wid] >= m.fullAfter) full = true;
  }

  // Light sleepers count the neighbours that left in this move.
  for (const { id: sid, near } of before) {
    if (!g.here.has(sid)) continue;
    const left = gone.filter((n) => near.includes(n)).length;
    if (!left) continue;
    g.wakes[sid] = (g.wakes[sid] ?? 0) + left;
    if (g.wakes[sid] >= (g.byId.get(sid).wakeAfter ?? 2)) {
      g.wakes[sid] = 0;
      events.push({ type: "wake", id: sid });
      events.push({ type: "heart", id: sid, left: --g.hearts });
    } else {
      events.push({ type: "stir", id: sid });
    }
  }

  // Inflaters count down, frogs hop, and what lost its rope drops.
  for (const pid of g.here) {
    const m = g.byId.get(pid);
    if (m.trait === "frog") events.push({ type: "hop", id: pid });
    if (m.trait !== "inflater" || g.moves > m.inflateAfter) continue;
    events.push(g.moves === m.inflateAfter ? { type: "inflate", id: pid } : { type: "count", id: pid, left: inflateLeft(g, pid) });
  }
  drop(g, events);

  // The boss is hurt by what flew, and throws the next monsters after every few presses, or at once when the pile is empty.
  hitBoss(g, flew, events);
  if (g.boss?.left > 0) {
    g.boss.turns++;
    if (throwsLeft(g) && (g.boss.turns >= g.boss.every || !g.here.size)) throwNext(g, events);
  }
  verdict(g, full, events);
  return events;
}

// Win, then loss, then a full swallower, then out of presses, then stuck.
function verdict(g, full, events) {
  if (g.boss ? g.boss.left <= 0 : g.here.size === 0) {
    if (g.here.size) events.push({ type: "scatter", ids: [...g.here] }); // the boss is down: everybody left runs off
    g.here.clear();
    finish(g, "won", events);
  } else if (g.hearts <= 0) finish(g, "lost", events);
  else if (full) finish(g, "full", events);
  else if (movesLeft(g) <= 0) finish(g, "spent", events);
  else if (freeMonsters(g).length === 0) finish(g, "stuck", events);
}

function finish(g, status, events) {
  g.status = status;
  events.push({ type: status });
}
