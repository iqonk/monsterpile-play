// The screens around the pile: the map of worlds, the wardrobe, the album, and the card after a level. Only drawing and buttons.
import { artUrl } from "./view.js";
import { hasShop, trial } from "./phone.js";
import { HATS, PRODUCTS, RARES, SHOP_HATS, WORLD, adFree, hasBought, isOpen, nextLevel, starsIn, starsOf, wear } from "./progress.js";
import { bringBack, fetchTags, purchase, tags } from "./shop.js";
import { save, store } from "./store.js";
import { T, fill } from "./words.js";


const $ = (id) => document.getElementById(id);
const make = (tag, cls = "", html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const LOCK = '<svg class="lock" viewBox="0 0 48 48"><path d="M14 22v-7c0-13 20-13 20 0v7M10 22h28v19H10zM24 29v6"/></svg>';
export const starRow = (n) => `<span class="three">${[0, 1, 2].map((i) => `<i class="star ${i < n ? "" : "empty"}"></i>`).join("")}</span>`;
export const countGems = () => document.querySelectorAll(".gems b").forEach((b) => { b.textContent = store.gems; });
export function bump(el) { el.animate([{ transform: "scale(1.35)" }, { transform: "none" }], { duration: 260, easing: "ease-out" }); }

// ---- the pictures of the worlds ----
const kept = {};
async function picture(world) {
  kept[world] ??= fetch(`art/world${world + 1}.svg`).then((r) => r.text());
  const box = document.createElement("div");
  box.innerHTML = await kept[world];
  return box.firstElementChild;
}
// Fills `box` with a world in which every finished level has its colours. `fresh` = the part that takes colour now.
export async function paintWorld(box, world, fresh = 0) {
  const svg = await picture(world);
  svg.querySelectorAll(".part").forEach((g, i) => g.classList.toggle("done", starsOf(store, world * WORLD + i + 1) > 0 && i + 1 !== fresh));
  box.replaceChildren(svg);
  return svg;
}

// ---- the map ----
let world = 0, count = 0, play = null;
export function setUp(levels, start) { count = levels; play = start; }
export function openMap(at = Math.floor((nextLevel(store, count) - 1) / WORLD)) {
  world = at;
  drawMap();
  if (!$("map").open) $("map").showModal();
}
async function drawMap() {
  const here = world, next = nextLevel(store, count);
  $("world").textContent = T.world[here];
  $("tally").innerHTML = `<i class="star"></i> ${starsIn(store, here)} / ${WORLD * 3}`;
  $("back").disabled = here === 0;
  $("forth").disabled = here === T.world.length - 1;
  $("dots").replaceChildren(...T.world.map((_, i) => make("i", i === here ? "on" : "")));
  countGems();
  const svg = await paintWorld($("scene"), here);
  if (here !== world) return; // already turned to another page
  svg.querySelectorAll(".part").forEach((g, i) => {
    const n = here * WORLD + i + 1, open = isOpen(store, n) || dev, boss = i === WORLD - 1;
    const b = make("button", `spot ${boss ? "boss" : ""} ${n === next ? "now" : ""}`, open ? `<b>${n}</b>${starsOf(store, n) ? starRow(starsOf(store, n)) : ""}` : LOCK);
    if (boss && open) b.prepend(Object.assign(new Image(), { src: artUrl(`boss${here + 1}`), alt: "" }));
    b.style.left = `${(g.dataset.x / 360) * 100}%`;
    b.style.top = `${(g.dataset.y / 460) * 100}%`;
    b.disabled = !open;
    b.setAttribute("aria-label", fill(T.level, n));
    b.onclick = () => { $("map").close(); play(n - 1); };
    $("scene").append(b);
  });
}
const dev = new URLSearchParams(location.search).has("dev");
const turn = (by) => { const to = world + by; if (to < 0 || to >= T.world.length) return; world = to; $("scene").animate([{ opacity: 0, transform: `translateX(${-by * 60}px)` }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" }); drawMap(); };
$("back").onclick = () => turn(-1);
$("forth").onclick = () => turn(1);
let from = null; // a swipe turns the page
$("scene").addEventListener("pointerdown", (e) => { from = e.clientX; });
$("map").addEventListener("pointerup", (e) => { if (from !== null && Math.abs(e.clientX - from) > 60) turn(e.clientX > from ? -1 : 1); from = null; });

const doll = (hat, body) => `<span class="doll"><img alt="" src="${artUrl(`blob${body}`)}"><img alt="" src="${artUrl("face-happy")}"><img alt="" class="tall ${hat}" src="${artUrl(`hat-${hat}`)}"></span>`;
const shake = (el) => el.animate([{ transform: "translateX(-7px)" }, { transform: "translateX(7px)" }, { transform: "none" }], { duration: 90, iterations: 3 });

// ---- the wardrobe ----
export function openWardrobe() {
  drawWardrobe();
  if (!$("wardrobe").open) $("wardrobe").showModal();
}
function drawWardrobe() {
  countGems();
  $("hats").replaceChildren(...[...Object.keys(HATS), ...SHOP_HATS.filter((h) => hasShop || store.hats.includes(h))].map((hat, i) => {
    const price = HATS[hat]; // none = only in the shop
    const own = store.hats.includes(hat), on = store.hat === hat;
    const b = make("button", `card ${on ? "on" : ""}`, `${doll(hat, (i % 8) + 1)}<span>${T.hat[hat]}</span><b class="${own || !price ? "" : "gem"}">${on ? T.wearing : own ? T.wear : price ?? T.inShop}</b>`);
    b.onclick = () => {
      if (!own && !price) return openShop();
      const what = wear(store, hat);
      save();
      if (what === "poor") {
        shake(b);
        $("short").textContent = fill(T.short, price - store.gems);
        return;
      }
      $("short").textContent = what === "bought" ? T.worn : "";
      drawWardrobe();
      bump($("hats").children[i]);
    };
    return b;
  }));
}
$("wardrobe").addEventListener("close", () => { $("short").textContent = ""; });

// ---- the shop ----
const DEALS = ["starter", "heroes"], PACKS = ["gems150", "gems500", "gems1200"];
const says = (text) => { $("shop-says").textContent = text; };
const quiet = () => says(trial ? T.trial : Object.keys(tags).length ? "" : T.shopClosed);
export async function openShop() {
  says("");
  drawShop();
  if (!$("shop").open) $("shop").showModal();
  if (!Object.keys(tags).length) { await fetchTags(); drawShop(); }
  quiet();
}
function drawShop() {
  countGems();
  $("no-breaks").textContent = adFree(store) ? T.noBreaksMine : T.noBreaks;
  const button = (id, cls, html) => {
    const mine = hasBought(store, id), b = make("button", cls, `${html}<b class="tag">${mine ? T.owned : tags[id] ?? "…"}</b>`);
    b.disabled = mine || !tags[id];
    b.onclick = () => take(id, b);
    return b;
  };
  $("deals").replaceChildren(...DEALS.map((id, i) => button(id, `card deal ${id}`, `<span class="dolls">${PRODUCTS[id].hats.map((h, k) => doll(h, i * 3 + k + 1)).join("")}</span><span class="what">${T[id]}<small>${T[`${id}What`]}</small></span>`)));
  $("packs").replaceChildren(...PACKS.map((id, i) => button(id, "card", `${i === 2 ? `<em>${T.bestValue}</em>` : ""}<span class="heap">${"<i></i>".repeat([3, 6, 10][i])}</span><span>${T[id]}</span><b class="gem">${PRODUCTS[id].gems}</b>`)));
}
let buying = false;
async function take(id, b) {
  if (buying) return; // one at a time: the store's sheet takes a moment to open
  buying = true;
  b.classList.add("busy");
  const end = await purchase(id);
  buying = false;
  drawShop();
  if (end === "bought") { says(PRODUCTS[id].hats.length ? T.gotHats : fill(T.gotGems, PRODUCTS[id].gems)); bump($("shop").querySelector(".gems")); }
  else if (end === "pending") says(T.pending);
  else if (end === "failed") says(T.failed);
  else quiet();
}
$("bring-back").onclick = async () => {
  says(T.moment);
  says(await bringBack(true) ? T.restored : T.noneFound);
  drawShop();
};
$("shop").addEventListener("close", () => { if ($("wardrobe").open) drawWardrobe(); });

// ---- the album ----
export function openAlbum() {
  countGems();
  $("caught").textContent = `${Object.keys(store.rares).length} / ${RARES}`;
  $("rares").replaceChildren(...T.rare.map((name, i) => {
    const times = store.rares[i + 1] ?? 0;
    return make("div", `card ${times ? "" : "unknown"}`, `<img alt="" src="${artUrl(`rare${i + 1}`)}"><span>${times ? name : "???"}</span>${times > 1 ? `<b>×${times}</b>` : `<small>${T.world[Math.floor(i / 2)]}</small>`}`);
  }));
  $("album").showModal();
}
export const rareName = (n) => T.rare[n - 1];

// ---- after a level ----
export async function showCard({ n, stars, gems, rare }) {
  const at = Math.floor((n - 1) / WORLD), part = ((n - 1) % WORLD) + 1;
  $("won-stars").innerHTML = starRow(0);
  $("won-gems").hidden = !gems;
  $("won-gems").innerHTML = `<b class="gem">+${gems}</b>`;
  $("won-rare").hidden = !rare;
  if (rare) $("won-rare").innerHTML = `<img alt="" src="${artUrl(`rare${rare}`)}"><span>${fill(T.cardCaught, rareName(rare))}</span>`;
  $("won").hidden = false;
  const svg = await paintWorld($("won-scene"), at, part);
  const piece = svg.querySelector(`[data-n="${part}"]`), slots = $("won-stars").querySelectorAll(".star");
  setTimeout(() => { piece.classList.add("done", "fresh"); }, 180);
  slots.forEach((s, i) => { if (i < stars) setTimeout(() => { s.classList.remove("empty"); s.animate([{ transform: "scale(2.4) rotate(-40deg)", opacity: 0 }, { transform: "scale(.85)", opacity: 1, offset: 0.7 }, { transform: "none" }], { duration: 300, easing: "ease-out" }); }, 120 + i * 170); });
  setTimeout(countGems, 500);
}

// Every screen closes with its own cross.
for (const d of document.querySelectorAll("dialog .shut")) d.onclick = () => d.closest("dialog").close();
