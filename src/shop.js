// Buying and watching: hands over what was paid for exactly once, and knows whether an ad is waiting.
import { hush } from "./audio.js";
import { buy, delivered, hasShop, loadAd, onSale, owned, playAd, prices, trial, undelivered } from "./phone.js";
import { PRODUCTS, adFree, grant, restore } from "./progress.js";
import { save, store } from "./store.js";

export let tags = {}; // the price of every product; empty while the store cannot be reached
export const fetchTags = async () => { tags = await prices(PRODUCTS); };

// First the gift is written down on the phone, only then the store hears that it arrived.
async function deliver(sale) {
  const isNew = !sale.taken && grant(store, sale.id, sale.number);
  if (isNew) await save();
  await delivered(sale.number);
  return isNew;
}
// Returns "bought" | "cancelled" | "pending" | "failed".
export async function purchase(id) {
  const sale = await buy(id, !PRODUCTS[id].once);
  if (typeof sale === "string") return sale;
  await deliver(sale);
  return "bought";
}
export async function bringBack(ask) {
  const ids = await owned(ask);
  if (restore(store, ids)) await save();
  return ids.length;
}
// `arrived` is called when something came later: a parent said yes, or the phone went off in the middle.
export async function openForBusiness(arrived) {
  if (!hasShop) return;
  onSale(async (sale) => { if (await deliver(sale)) arrived(); });
  for (const sale of await undelivered()) if (await deliver(sale)) arrived();
  await bringBack(false);
  fill();
  setInterval(fill, 60000);
  await fetchTags();
}

// ---- ads ----
const FRESH = 55 * 60000; // Google throws an ad away after an hour
const BREAK_EVERY = 12; // levels won between two ads the player did not ask for
const got = { gift: -Infinity, break: -Infinity }; // when each kind was loaded
const ready = (kind) => Date.now() - got[kind] < FRESH;
export const adReady = () => ready("gift");
export const countWin = () => { store.sinceAd++; }; // since the last ad of any kind; remembered, or short visits would never count up

let filling = false, playing = false;
async function fill() { // one after the other: the first one also asks for consent
  if (filling || playing) return;
  filling = true;
  for (const kind in got) if (!ready(kind) && !(kind === "break" && adFree(store)) && await loadAd(kind)) got[kind] = Date.now();
  filling = false;
}
async function play(kind) {
  got[kind] = -Infinity;
  playing = true;
  hush(true);
  const seen = trial ? await pretend() : await playAd(kind);
  hush(false);
  playing = false;
  store.sinceAd = 0;
  save();
  fill();
  return seen;
}
// An ad the player asked for. Resolves with true when it was watched to the end.
export const watchAd = async () => adReady() && play("gift");
// Between two levels. Without an ad or a connection there is simply none.
export const breakDue = () => !adFree(store) && store.sinceAd >= BREAK_EVERY && ready("break");
export const breakAd = () => play("break");
function pretend() {
  const box = document.getElementById("fake-ad");
  box.showModal();
  return new Promise((done) => {
    const end = (seen) => { clearTimeout(timer); box.close(); done(seen); };
    const timer = setTimeout(end, 2500, true);
    box.querySelector("button").onclick = () => end(false);
    box.oncancel = (e) => e.preventDefault();
  });
}
