// Stars, gems, what is open and what is owned: rules only, no drawing.
export const PRICES = { hint: 5, press: 8, rocket: 12 };
export const HATS = { party: 30, flower: 40, cap: 60, shades: 80, chef: 100, pirate: 140, wizard: 180, crown: 250, bow: 50, beanie: 90, cowboy: 130, bunny: 160, viking: 220, shemagh: 300, ufo: 400, dragon: 500 };
// For real money. `usd` is only for the trial shop: on a phone Apple says the price. `once` = bought one time and kept for ever.
export const PRODUCTS = {
  starter: { gems: 300, hats: ["propeller"], usd: 1.99, once: true },
  heroes: { gems: 0, hats: ["knight", "ninja", "robin"], usd: 2.99, once: true },
  gems150: { gems: 150, hats: [], usd: 0.99 },
  gems500: { gems: 500, hats: [], usd: 2.99 },
  gems1200: { gems: 1200, hats: [], usd: 5.99 },
};
export const SHOP_HATS = Object.values(PRODUCTS).flatMap((p) => p.hats);
export const WORLD = 10; // levels in a world
export const RARES = 16; // two per world
export const LIT = 2; // gems for filling the excitement meter
const START = 15, PER_STAR = 3, PER_BOSS = 15, NEW_RARE = 10, OLD_RARE = 3;

// Three stars = no press wasted and no heart lost. Finishing is always worth one.
// A rocket skips the thinking, so with it two is the most.
export const starsFor = ({ moves, par, lost, rocket }) => Math.max(1, Math.min(rocket ? 2 : 3, 3 - Math.max(0, moves - par) - lost));

export const starsOf = (store, n) => store.levels[n]?.stars ?? 0;
export const isOpen = (store, n) => n === 1 || starsOf(store, n) > 0 || starsOf(store, n - 1) > 0;
// The first level that is not finished yet; after the last one, the last one.
export function nextLevel(store, count) {
  for (let n = 1; n <= count; n++) if (!starsOf(store, n)) return n;
  return count;
}
export const starsIn = (store, world) => Array.from({ length: WORLD }, (_, i) => starsOf(store, world * WORLD + i + 1)).reduce((a, b) => a + b, 0);

// Writes down a finished level. Only stars that are new pay. Returns the gems.
export function finish(store, n, stars, boss) {
  const row = (store.levels[n] ??= { tries: 0, mistakes: 0 }), had = row.stars ?? 0;
  row.stars = Math.max(had, stars);
  const gems = Math.max(0, stars - had) * PER_STAR + (boss && !had ? PER_BOSS : 0);
  store.gems += gems;
  return gems;
}

export function pay(store, price) {
  if (store.gems < price) return false;
  store.gems -= price;
  store.boughtGems = Math.min(store.boughtGems ?? 0, store.gems); // the free ones go first
  return true;
}
const giveHats = (store, hats) => { const fresh = hats.filter((h) => !store.hats.includes(h)); store.hats.push(...fresh); return fresh.length; };
export const hasBought = (store, id) => Boolean(PRODUCTS[id].once) && PRODUCTS[id].hats.every((h) => store.hats.includes(h));
// Hands over one sale. The same sale can come twice (Apple repeats it until it is confirmed): then it is false.
export function grant(store, id, number) {
  const product = PRODUCTS[id];
  if (!product || (store.paid ??= []).includes(number)) return false;
  store.paid.push(number);
  store.gems += product.gems;
  store.boughtGems = (store.boughtGems ?? 0) + product.gems;
  giveHats(store, product.hats);
  return true;
}
// A new phone, same player: the hats and the quiet between levels come back. Gems were used up where they were bought.
// True when something changed.
export function restore(store, ids) {
  const known = ids.filter((id) => PRODUCTS[id]), first = known.length > 0 && !store.restored;
  if (first) store.restored = true;
  return giveHats(store, known.flatMap((id) => PRODUCTS[id].hats)) > 0 || first;
}
// Whoever paid once, for anything, never gets an ad between levels again.
export const adFree = (store) => Boolean(store.restored || store.paid?.length);
// In an endless run every help can be used once.
export const canUse = (run, help) => !run?.used?.[help];
export const markUsed = (run, help) => { if (run) (run.used ??= {})[help] = true; };

// Who comes to visit: one of this world's two, or anybody in the endless mode; first the ones not caught yet.
export function pickRare(store, world, rand = Math.random) {
  const all = world === null ? Array.from({ length: RARES }, (_, i) => i + 1) : [world * 2 + 1, world * 2 + 2];
  const fresh = all.filter((n) => !store.rares[n]), list = fresh.length ? fresh : all;
  return list[Math.floor(rand() * list.length)];
}
export function keepRare(store, n) {
  const gems = store.rares[n] ? OLD_RARE : NEW_RARE;
  store.rares[n] = (store.rares[n] ?? 0) + 1;
  store.gems += gems;
  return gems;
}

// Buys it or puts it on; the one that is on comes off. Returns "bought" | "on" | "off" | "poor".
export function wear(store, hat) {
  if (store.hat === hat) { store.hat = null; return "off"; }
  const bought = !store.hats.includes(hat);
  if (bought) {
    if (!(hat in HATS) || !pay(store, HATS[hat])) return "poor";
    store.hats.push(hat);
  }
  store.hat = hat;
  return bought ? "bought" : "on";
}

// Records from the game with 40 levels: the same levels moved to other numbers. Nothing that was finished is lost.
const MOVED = { 10: 13, 11: 15, 12: 17, 13: 22, 14: 16, 15: 18, 16: 25, 17: 24, 18: 27, 19: 28, 20: 32, 21: 34, 22: 35, 23: 37, 24: 38, 25: 42, 26: 52, 27: 54, 28: 56, 29: 62, 30: 66, 31: 44, 32: 45, 33: 47, 34: 57, 35: 48, 36: 59, 37: 64, 38: 68, 39: 72, 40: 75 };
// 2026-12-28: the new ideas come much earlier (the rope was level 61, now 7). Old number: new number.
const EARLIER = { 7: 9, 8: 17, 9: 18, 13: 36, 14: 35, 15: 28, 16: 24, 17: 29, 18: 25, 19: 37, 22: 41, 23: 22, 24: 31, 25: 42, 26: 38, 27: 32, 28: 44, 29: 46, 31: 13, 32: 48, 33: 14, 34: 33, 35: 34, 36: 39, 37: 51, 38: 45, 39: 52, 41: 26, 42: 53, 43: 27, 44: 8, 45: 23, 46: 43, 48: 49, 49: 54, 51: 15, 52: 56, 53: 16, 54: 57, 56: 61, 57: 59, 59: 62, 61: 7, 62: 63, 63: 19 };
const now = (n) => EARLIER[n] ?? n;
export function upgrade(store, levels) {
  if (store.v === 4) return;
  const old = store.levels;
  store.levels = {};
  if (store.v === 3) for (const [n, row] of Object.entries(old)) store.levels[now(+n)] = row;
  else {
    store.gems = START;
    for (const [n, row] of Object.entries(old)) {
      const to = now(MOVED[n] ?? +n), level = levels[to - 1];
      store.levels[to] = { tries: row.tries, mistakes: row.mistakes };
      // Without a press to spare and without a mistake it can only have been perfect. Otherwise nobody knows: one star.
      if (+n <= store.best) finish(store, to, level.maxMoves === level.par && !row.mistakes ? 3 : 1, false);
    }
    delete store.best;
  }
  store.v = 4;
}
