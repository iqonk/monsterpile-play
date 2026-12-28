// Solver, hint and difficulty. Uses the real rules, so it can never disagree with the game.
import { cloneGame, freeMonsters, press } from "./rules.js";

function stateKey(g) {
  let last = 0, clock = g.maxMoves < Infinity || !!g.boss, mimic = false;
  for (const id of g.here) {
    const m = g.byId.get(id);
    last = Math.max(last, m.inflateAfter ?? 0);
    if (m.trait === "frog") clock = true;
    if (m.trait === "mimic") mimic = true;
  }
  const still = (o) => Object.entries(o).filter(([id, n]) => n && g.here.has(id)).sort().join(";");
  return [...g.here].join() + "|" + (clock ? g.moves : Math.min(g.moves, last)) + "|" + still(g.wakes) + "|" + still(g.jumped) + "|" +
    still(g.eaten) + "|" + still(g.fell) + "|" + (mimic ? g.last : "") + "|" + (g.boss ? `${g.boss.left},${g.boss.turns},${g.boss.wave}` : "");
}

// Fewest hearts lost from here to an empty pile, and the first move that gets it.
// Blocked presses only cost a heart and change nothing, so they are never useful.
export function solve(game) {
  const memo = new Map();
  const start = { ...cloneGame(game), hearts: Infinity };
  const search = (g) => {
    if (g.status !== "playing") return { loss: g.status === "won" ? 0 : Infinity, move: null };
    const key = stateKey(g);
    if (memo.has(key)) return memo.get(key);
    let best = { loss: Infinity, move: null };
    for (const id of freeMonsters(g)) {
      const next = cloneGame(g);
      const lost = press(next, id).filter((e) => e.type === "heart").length;
      const loss = lost + search(next).loss;
      if (loss < best.loss) best = { loss, move: id };
      if (best.loss === 0) break;
    }
    memo.set(key, best);
    return best;
  };
  return search(start);
}

// Next correct monster, or null when the hearts left cannot finish the pile.
export function hint(game) {
  const { loss, move } = solve(game);
  return loss < game.hearts ? move : null;
}

export function solution(game) {
  const g = cloneGame(game);
  const path = [];
  while (g.status === "playing") {
    const id = hint(g);
    if (!id) return null;
    press(g, id);
    path.push(id);
  }
  return path;
}

// Fewest presses that empty the pile without losing a heart, ignoring the level's own limit.
export function fewestMoves(game) {
  const memo = new Map();
  const search = (g) => {
    if (g.status !== "playing") return g.status === "won" ? 0 : Infinity;
    const key = stateKey(g);
    if (memo.has(key)) return memo.get(key);
    let best = Infinity;
    for (const id of freeMonsters(g)) {
      const next = cloneGame(g);
      if (!press(next, id).some((e) => e.type === "heart")) best = Math.min(best, 1 + search(next));
    }
    memo.set(key, best);
    return best;
  };
  return search({ ...cloneGame(game), maxMoves: Infinity });
}

// Difficulty, computed exactly instead of by sampling:
// winRate  - chance that a player pressing random FREE monsters wins without losing a heart.
// openness - average share of the remaining monsters that are free (low = hard to spot the right one).
export function difficulty(game) {
  const memo = new Map();
  const win = (g) => {
    if (g.status !== "playing") return g.status === "won" ? 1 : 0;
    const key = stateKey(g);
    if (memo.has(key)) return memo.get(key);
    const free = freeMonsters(g);
    let sum = 0;
    for (const id of free) {
      const next = cloneGame(g);
      if (!press(next, id).some((e) => e.type === "heart")) sum += win(next);
    }
    const p = free.length ? sum / free.length : 0;
    memo.set(key, p);
    return p;
  };
  const winRate = win({ ...cloneGame(game), hearts: Infinity });

  const g = cloneGame(game);
  const shares = [];
  for (const id of solution(game) ?? []) {
    shares.push(freeMonsters(g).length / g.here.size);
    press(g, id);
  }
  return { winRate, openness: shares.reduce((a, b) => a + b, 0) / (shares.length || 1) };
}
