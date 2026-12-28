// Everything is remembered on this phone only.
import { keep, kept } from "./phone.js";

const KEY = "monsterpile2";
const fresh = () => ({ v: 4, gems: 15, sound: true, bed: true, buzz: true, levels: {}, met: {}, run: null, endlessBest: 0, hat: null, hats: [], rares: {}, lastRare: 0, boughtGems: 0, paid: [], restored: false, sinceAd: 0, lang: null });

async function load() {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? await kept(KEY));
    // A record without a version is from the game with 40 levels: progress.js moves it over.
    return old ? { ...fresh(), v: 2, ...old } : fresh();
  } catch {
    return fresh();
  }
}
export const store = await load();

export function save() {
  const text = JSON.stringify(store), safe = keep(KEY, text);
  try {
    localStorage.setItem(KEY, text);
  } catch { /* private browsing: play without a record */ }
  return safe;
}
export function record(id, field) {
  const row = (store.levels[id] ??= { tries: 0, mistakes: 0 });
  row[field]++;
  save();
}
// The levels from the beginning. The settings stay, and so does everything that may have cost money.
export function newPlayer() {
  const { sound, bed, buzz, lang, hat, hats, boughtGems, paid, restored } = store, begin = fresh();
  Object.assign(store, begin, { sound, bed, buzz, lang, hat, hats, boughtGems, paid, restored, gems: begin.gems + boughtGems });
  delete store.hype;
  save();
}
