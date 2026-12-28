import { coverersOf, createGame, cloneGame, extraPress, freeMonsters, movesLeft, pass, press, rocket } from "./rules.js";
import { hint } from "./solver.js";
import { createView, drawTrait, loadArt } from "./view.js";
import { ambience, audio, buzz, sound, unlock } from "./audio.js";
import { ARRIVES, propose } from "./generate.js";
import { FULL, feel, newHype, rewind } from "./hype.js";
import { STARS, newRun, settle } from "./endless.js";
import { LIT, PRICES, RARES, WORLD, canUse, finish, keepRare, markUsed, nextLevel, pay, pickRare, starsFor, starsOf, upgrade } from "./progress.js";
import { bump, countGems, openAlbum, openMap, openShop, openWardrobe, rareName, setUp, showCard } from "./screens.js";
import { canBuzz, hasShop } from "./phone.js";
import { adReady, breakAd, countWin, openForBusiness, watchAd } from "./shop.js";
import { newPlayer, record, save, store } from "./store.js";

// One short line per new thing; a level asks for it with "guide".
const GUIDE = {
  tap: "هدفك: طيّر الكومة كلها! ابدأ باللي فوق",
  all: "طيّرهم كلهم! الغامق فوقه وحش، خلّه بعدين",
  sneezer: "أبو خشم يعطس، ويطيّر اللي قدام خشمه",
  chain: "عندك ضغطة وحدة! خشم على خشم؟ كلهم يطيرون",
  taps: "الرقم فوق هو ضغطاتك. طيّرهم كلهم قبل ما يخلص!",
  swallower: "الشفّاط ياكل واحد بعد كل ضغطة. طيّره قبل ما ياكل 3!",
  portal: "اللي على البوابة ينتقل للدائرة الثانية ويغطي اللي تحتها. اضغطه مرة ثانية ويطير",
  edges: "من هنا ما فيه تغميق. اللي حافته البيضا كاملة ما فوقه أحد",
  big: "كومة عملاقة! خذ وقتك وفكّر قبل أول ضغطة",
  endless: "3 قلوب للرحلة كلها. كل ضغطة توفّرها نجمة، و5 نجوم ترجّع لك قلب",
  sticky: "ماسكين يد بعض؟ يطلعون مع بعض",
  inflater: "الرقم ينقص مع كل ضغطة. عند الصفر ينتفخ ويغطي اللي حوله",
  lightSleeper: "نومه خفيف. إذا طلع اثنين من جنبه يصحى وتخسر قلب",
  boss: "الزعيم! كل وحش يطير يضربه، والسلسلة أقوى بكثير. وانتبه، يرمي عليك وحوش",
  bomb: "القنبلة تطيّر كل اللي لازق فيها، حتى المغطّى",
  hanger: "المعلّق ماسك حبله واحد تحت. إذا طار اللي ماسكه، يطيح على الدائرة",
  frog: "الضفدع ينط بعد كل ضغطة. الدائرة الخضرا مكانه الجاي",
  train: "قطار! اللي قدّام يسحب كل اللي وراه، حتى المغطّى",
  mimic: "المقلّد يسوي مثل آخر وحش ضغطته. اضغط أبو خشم وشف وش يصير",
  swinger: "اقطع الحبل بإصبعك! يتأرجح ويطيّر اللي قدامه",
};
const TRAITS = ["sneezer", "swallower", "boss", "bomb", "sticky", "hanger", "inflater", "frog", "lightSleeper", "train", "portal", "mimic", "swinger"];
const uses = (level, t) => t === "boss" ? !!level.boss : level.monsters.some((m) => m.trait === t || (t === "portal" && m.portal) || (t === "hanger" && m.heldBy) || (t === "train" && m.pulls));
const UNLOCK = 5; // finish this many levels to open the endless mode
const HELPED = 5; // the first levels paint covered monsters dark
// Said when nobody has pressed for a while. It never says which press is right.
const WAITING = ["فيه وحش تقدر تضغطه، دوّره", "شف الحواف: مين اللي ما فوقه أحد؟", "خذ راحتك، بس فيه واحد ينتظرك"];
const TALK = 12, STIR = 20; // seconds
const GUESTS_FROM = 8, STAYS = 3; // rare visitors: from this level on, and for how many presses

const $ = (id) => document.getElementById(id);
const json = (url) => fetch(url).then((r) => r.json());
const dev = new URLSearchParams(location.search).has("dev"); // ?dev opens every level

const names = await json("levels/index.json");
const [levels] = await Promise.all([Promise.all(names.map((n) => json(`levels/${n}.json`))), loadArt()]);

upgrade(store, levels);
save();
store.hype ??= newHype();
let shown = store.hype.points; // what the meter shows; it follows the drops of colour, not the rules
let atHome = false; // the start menu: the pile behind the buttons is only a toy
const view = createView($("stage"), sound, {
  meterAt: () => atHome ? { x: innerWidth / 2, y: 130 } : meterSpot,
  filled: () => { if (atHome) return hop(); shown += (store.hype.points - shown) / 2; showHype(true); },
  bossHit: (left) => { showHealth(left); $("health").animate([{ transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: 90, iterations: 2 }); },
});
let index = 0, level = null, game = null, combo = 0, touched = false;
let run = null; // the endless run being played; null = normal levels
let skip = null; // what a tap does while an ending plays
let hypeBefore = null; // the meter when this level began
let idle = 0; // seconds since the last touch
let meterSpot = { x: 0, y: 0 };
let armed = false; // the rocket is in the hand and waits for a monster
let treated = false; // an ad already gave a press in this level
let rocketed = false, gifted = 0; // used a rocket in this level; presses spent on a visitor
let guest = null; // the rare visitor of this level: { n, after, left, caught }

const worldOf = (i) => Math.floor(i / WORLD);

function begin(nextLevel, number, hearts = nextLevel.hearts) {
  if (game && !atHome && game.status !== "won") rewind(store.hype, hypeBefore);
  hypeBefore = { ...store.hype };
  atHome = false;
  retune();
  level = nextLevel;
  game = createGame({ ...level, hearts });
  combo = gifted = idle = 0;
  touched = armed = rocketed = treated = false;
  skip = null;
  guest = invite();
  $("number").textContent = number;
  for (const id of ["home", "won"]) $(id).hidden = true;
  $("hud").hidden = false;
  $("restart").classList.remove("nudge");
  document.body.className = run ? "endless" : `w${worldOf(index) + 1}`;
  if (TRAITS.includes(level.guide)) store.met[level.guide] = true;
  save();
  say(lesson());
  showHearts();
  showStars();
  settleHype();
  $("hype").hidden = !!level.boss;
  $("health").hidden = !level.boss;
  if (level.boss) showHealth(level.boss.health);
  view.setLevel(level, game, !run && index < HELPED, {
    bossArt: level.boss ? `boss${run ? ((run.pile / 10 - 1) % 8) + 1 : worldOf(index) + 1}` : null,
    hatArt: store.hat && `hat-${store.hat}`,
  });
  showMoves();
  showHelp();
  pointFinger();
}

function start(i) {
  run = null;
  index = i;
  begin(levels[i], i + 1);
}

// The first two levels keep saying the goal and count down to it; later a new thing is explained once.
function lesson() {
  if (run || index > 1 || !game.moves) return GUIDE[level.guide];
  if (index === 0 && game.moves === 1) return "كذا! طار، واللي تحته صار فوق. كمّل";
  return game.here.size === 1 ? "باقي واحد!" : `كمّل، باقي ${game.here.size}`;
}
function say(text = "", soft = false) {
  $("guide").hidden = !text;
  $("guide").classList.toggle("soft", soft);
  $("guide").textContent = text;
}
function showHearts(broken = false) {
  $("hearts").replaceChildren(...Array.from({ length: 3 }, (_, i) => {
    const h = document.createElement("i");
    h.className = i < game.hearts ? "heart" : i === game.hearts && broken ? "heart lost breaking" : "heart lost";
    return h;
  }));
  $("hearts").setAttribute("aria-label", `القلوب ${game.hearts}`);
}
function showHype(pulse) {
  $("hype").firstElementChild.style.width = `${(100 * shown) / FULL}%`;
  $("hype").setAttribute("aria-label", `عداد الحماس ${Math.round((100 * shown) / FULL)} من 100`);
  if (pulse) $("hype").animate([{ transform: "scale(1.05, 1.22)" }, { transform: "none" }], 140);
}
function showHealth(left) {
  $("health").style.setProperty("--left", `${(100 * left) / level.boss.health}%`);
  $("health").lastElementChild.textContent = left;
  $("health").setAttribute("aria-label", `صحة الزعيم ${left} من ${level.boss.health}`);
}
// The meter and the flames as the rules have them, with nothing left on the way.
function settleHype() {
  shown = store.hype.points;
  showHype();
  $("hype").classList.toggle("lit", store.hype.fire > 0);
  view.burning(store.hype.fire > 0 && !atHome);
}
function showStars() {
  $("stars").hidden = !run;
  if (!run) return;
  $("stars").replaceChildren(...Array.from({ length: STARS }, (_, i) => {
    const s = document.createElement("i");
    s.className = i < run.stars ? "star" : "star empty";
    return s;
  }));
  $("stars").setAttribute("aria-label", `النجوم ${run.stars} من ${STARS}`);
}
function showMoves() {
  const left = movesLeft(game);
  $("moves").hidden = left === Infinity;
  $("moves").lastElementChild.textContent = left;
  $("moves").classList.toggle("low", left === 1);
  $("moves").setAttribute("aria-label", `الضغطات الباقية ${left}`);
}
// Level 1: the finger shows every press. A new monster: only the first press. The rest is for the player to solve.
function pointFinger() {
  const { guide } = level;
  const on = guide && !["all", "taps", "big", "endless", "edges", "boss"].includes(guide) && !run && game.status === "playing" && (guide === "tap" || game.moves === 0);
  view.point(!on ? null : guide === "swinger" ? level.monsters.find((m) => m.trait === "swinger").id : hint(game));
}

function tap(id) {
  if (game.status !== "playing") return;
  if (!touched && !run) record(index + 1, "tries");
  touched = true;
  view.squash(id);
  if (armed) {
    armed = false;
    rocketed = true;
    pay(store, PRICES.rocket);
    markUsed(run, "rocket");
    say(lesson());
    countGems();
    react(rocket(game, id));
    showHelp();
    return;
  }
  react(press(game, id));
}

// Shows what one press did, and what follows from it.
function react(events, quiet = false) {
  $("restart").classList.remove("nudge");
  const hurt = events.filter((e) => e.type === "heart").length;
  const won = game.status === "won";
  const end = view.play(events, combo, won ? (run ? 0.4 : 0.75) : 0);
  const exits = events.filter((e) => e.type === "exit");
  const flew = exits.reduce((n, e) => n + 1 + (game.eaten[e.id] ?? 0), 0); // a swallower brings its meals along
  const mood = quiet && !hurt ? null : feel(store.hype, flew, hurt > 0 || (game.status !== "playing" && !won));
  if (mood === "lit") {
    store.gems += LIT;
    view.after(end + 0.5, () => { settleHype(); view.ignite(); sound("lit"); buzz([30, 30, 60]); countGems(); bump($("hud").querySelector(".gems")); });
  } else if (mood === "lost") view.after(end, () => { settleHype(); $("hype").animate([{ transform: "translateX(-9px) rotate(-2deg)" }, { transform: "translateX(9px) rotate(2deg)" }, { transform: "none" }], { duration: 110, iterations: 3 }); });
  else view.after(end + 0.5, settleHype);
  save();
  showMoves();
  showHelp();
  pointFinger();
  combo = hurt ? 0 : combo + 1;
  const big = events.some((e) => ["sneeze", "boom", "swing"].includes(e.type));
  buzz(hurt ? [30, 40, 30] : big ? 35 : 12);
  if (hurt) {
    for (let i = 0; i < hurt && !run; i++) record(index + 1, "mistakes");
    view.after(end, () => { showHearts(true); sound("heart"); });
  }
  if (!run && game.status === "playing") {
    if (index < HELPED && events.some((e) => e.type === "blocked")) say("هذا فوقه وحش! طيّر اللي فوقه أول");
    else if (index < 2) say(lesson());
  }
  if (game.status === "playing" && !hurt && !quiet) welcome(end);
  if (run) return afterEndlessTap(end);
  if (won) {
    const stars = starsFor({ moves: game.moves - gifted, par: level.par, lost: level.hearts - game.hearts, rocket: rocketed });
    const gems = finish(store, index + 1, stars, !!level.boss) + takeGuest();
    countWin();
    save();
    const rare = guest?.caught ? guest.n : 0;
    const card = () => { say(); document.body.classList.add("finished"); showCard({ n: index + 1, stars, gems, rare }); $("double").hidden = !gems || !adReady(); doubled = gems; };
    view.after(end + 0.1, () => { view.celebrate(); buzz([20, 40, 20, 40, 60]); skip = card; });
    view.after(end + 0.6, () => { if (skip === card) skip = null, card(); });
  } else if (game.status !== "playing") {
    skip = game.status === "spent" && canSave() ? offer : () => start(index);
    view.after(end + 0.45, () => view.gag(game.status));
    view.after(end + (skip === offer ? 0.9 : 1.7), () => skip?.());
  }
}

// ---- bought help ----
// Would one more press really finish it? Only then is it offered: nobody pays for nothing.
function canSave() {
  if (!canUse(run, "press") || (store.gems < PRICES.press && !adPress())) return false;
  const g = cloneGame(game);
  extraPress(g);
  return freeMonsters(g).length > 0 && hint(g) !== null;
}
const adPress = () => adReady() && !treated;
function offer() {
  skip = null;
  $("one-more").hidden = store.gems < PRICES.press;
  $("one-more-ad").hidden = !adPress();
  $("one-more").lastElementChild.textContent = PRICES.press;
  if (!$("spent").open) $("spent").showModal();
}
function addPress(free = false) {
  if (!canUse(run, "press")) return say("ضغطة زيادة مرة وحدة في الرحلة، واستخدمتها", true);
  if (!free && !pay(store, PRICES.press)) return poor(PRICES.press);
  markUsed(run, "press");
  extraPress(game);
  save();
  countGems();
  showMoves();
  showHelp();
  bump($("moves"));
}
const poor = (price) => { say(`ناقصك ${price - store.gems} مجوهرات. النجوم والزعماء يعطونك`, true); bump($("hud").querySelector(".gems")); };
$("one-more").onclick = () => saved(false);
$("one-more-ad").onclick = async () => {
  if (await watchAd()) { treated = true; saved(true); }
  else offer(); // closed too early: the other ways are still there
};
function saved(free) {
  $("spent").close();
  addPress(free);
  // The gag let everybody drop: put back who is still in the pile.
  view.resume();
}
$("no-more").onclick = () => { $("spent").close(); again(); };
$("spent").addEventListener("cancel", (e) => e.preventDefault());
const again = () => { if (run) { settleRun(); if (run) startPile(); } else start(index); };

function showHelp() {
  for (const name of ["hint", "press", "rocket"]) {
    const b = $(name);
    b.querySelector(".price").textContent = PRICES[name];
    b.classList.toggle("spent", store.gems < PRICES[name] || !canUse(run, name));
  }
  $("press").hidden = game.maxMoves === Infinity;
  $("rocket").classList.toggle("armed", armed);
  countGems();
}
$("press").onclick = () => { if (game.status === "playing") addPress(); };
$("rocket").onclick = () => {
  if (game.status !== "playing") return;
  if (armed) { armed = false; say(lesson()); return showHelp(); }
  if (!canUse(run, "rocket")) return say("الصاروخ مرة وحدة في الرحلة، واستخدمته", true);
  if (store.gems < PRICES.rocket) return poor(PRICES.rocket);
  armed = true;
  say(run ? "اختر أي وحش، حتى المغطّى!" : "اختر أي وحش، حتى المغطّى! (أقصى شي نجمتين)");
  showHelp();
};
$("hint").onclick = () => {
  if (game.status !== "playing") return;
  if (!canUse(run, "hint")) return say("التلميح مرة وحدة في الرحلة، واستخدمته", true);
  const id = hint(game);
  if (!id) { // no way to finish from here: say so for free
    if (run) return say("ما بقى حل من هنا. كمّل ضغطاتك وتعيد الكومة", true);
    say("ما بقى حل من هنا. ابدأها من جديد", true);
    return $("restart").classList.add("nudge");
  }
  if (store.gems < PRICES.hint && adReady()) return $("treat").showModal();
  if (!pay(store, PRICES.hint)) return poor(PRICES.hint);
  showHint(id);
};
function showHint(id) {
  markUsed(run, "hint");
  save();
  showHelp();
  view.hint(id);
}
$("treat-yes").onclick = async () => {
  const seen = await watchAd();
  $("treat").close();
  if (seen) showHint(hint(game));
};
$("treat-no").onclick = () => $("treat").close();
let doubled = 0; // the gems of the level that was just won
$("double").onclick = async () => {
  $("double").hidden = true;
  if (!await watchAd()) return;
  store.gems += doubled;
  save();
  $("won-gems").innerHTML = `<b class="gem">+${doubled * 2}</b>`;
  countGems();
};

// ---- the rare visitor ----
// It brings a press of its own: spend it to catch the visitor, or keep it for the pile.
function invite() {
  if (level.boss || level.guide || (!run && index + 1 < GUESTS_FROM)) return null;
  store.lastRare++;
  if (Math.random() > 0.07 * store.lastRare) return null;
  return { n: pickRare(store, run ? null : worldOf(index)), after: 1 + Math.floor(Math.random() * 2), left: STAYS, caught: false, here: false };
}
function welcome(end) {
  if (!guest || guest.caught || guest.left <= 0) return;
  if (!guest.here) {
    if (game.moves < guest.after || game.here.size < 3) return;
    guest.here = true;
    store.lastRare = 0;
    if (game.maxMoves < Infinity) extraPress(game);
    save();
    view.after(end + 0.4, () => {
      view.visit(`rare${guest.n}`, guest.left);
      say(game.maxMoves < Infinity ? "زائر نادر، ومعه ضغطة هدية! تمسكه فيها، ولا توفّرها؟" : "زائر نادر! امسكه قبل ما يهرب");
      showMoves();
      bump($("moves"));
      buzz([15, 30, 15]);
    });
    return;
  }
  guest.left--;
  view.after(end, () => view.visitor(guest.left));
  if (!guest.left) view.after(end + 0.2, () => say("هرب! بيرجع لك يوم ثاني", true));
}
function grab() {
  guest.caught = true;
  if (game.maxMoves < Infinity) gifted++;
  view.catchRare();
  sound("pop", 6);
  buzz([20, 30, 40]);
  say(`مسكت ${rareName(guest.n)}! خلّص الكومة ويصير لك`);
  react(pass(game), true);
}
const takeGuest = () => guest?.caught ? keepRare(store, guest.n) : 0;

// ---- endless mode ----
const ready = {}; // pile number -> level made ahead of time
let waiting = 0; // the pile number the screen is waiting for
const maker = new Worker(new URL("./maker.js", import.meta.url), { type: "module" });
function arrived({ n, level: made }) {
  ready[n] = made;
  if (waiting === n) startPile();
}
maker.onmessage = (e) => arrived(e.data);
maker.onerror = async () => { // very old browsers: make it here instead
  const { endlessPile } = await import("./generate.js");
  if (waiting) arrived({ n: waiting, level: endlessPile(waiting, Math.random) });
};

function openEndless() {
  run = store.run ??= newRun();
  startPile();
}
function startPile() {
  const n = run.pile;
  run.level ??= ready[n] ?? null;
  delete ready[n];
  if (!run.level) { waiting = n; maker.postMessage(n); return; }
  waiting = 0;
  // Explain what this player has not met yet, one thing at a time.
  const guide = n === 1 ? "endless" : TRAITS.find((t) => !store.met[t] && uses(run.level, t));
  begin({ ...run.level, guide }, n, run.hearts);
  if (!ready[n + 1]) maker.postMessage(n + 1);
}
// Writes down how this pile ended.
function settleRun() {
  const { status } = game, pile = run.pile;
  const { over, healed, stars } = settle(run, game);
  if (status === "won") {
    store.gems += 1 + stars + (level.boss ? 10 : 0);
    takeGuest();
  }
  const reached = Math.max(store.endlessBest, status === "won" ? run.pile : pile);
  const broke = reached > store.endlessBest && store.endlessBest > 0;
  store.endlessBest = reached;
  if (over) store.run = null;
  save();
  if (over) { showOver(pile, broke); run = null; }
  return { over, healed, stars };
}
function afterEndlessTap(end) {
  run.hearts = game.hearts;
  save();
  if (game.status === "playing") return;
  const { status } = game;
  if (status === "won") {
    const { healed, stars } = settleRun();
    skip = startPile;
    view.after(end + 0.1, () => {
      view.celebrate(true);
      if (stars) view.cheer(`+${stars}★`);
      if (guest?.caught) say(`${rareName(guest.n)} صار في ألبومك!`);
      showStars();
      countGems();
      if (healed) { game.hearts++; showHearts(); }
      buzz([20, 40, 20]);
    });
    view.after(end + 1.35, () => skip?.());
  } else {
    const saved = status === "spent" && canSave();
    skip = saved ? offer : again;
    view.after(end + 0.45, () => { view.gag(status); if (!saved && status !== "lost") { game.hearts = run.hearts - 1; showHearts(true); game.hearts++; } });
    view.after(end + (saved ? 0.9 : 1.7), () => skip?.());
  }
}
function showOver(pile, broke) {
  skip = null;
  $("reached").textContent = pile;
  $("over").classList.toggle("best", broke);
  $("verdict").textContent = broke ? "رقم قياسي جديد!" : pile >= store.endlessBest ? "عادلت رقمك القياسي" : `رقمك القياسي ${store.endlessBest}`;
  $("over").showModal();
}
$("again").onclick = () => { $("over").close(); openEndless(); };
$("leave").onclick = () => { $("over").close(); goHome(); };
$("over").addEventListener("cancel", (e) => e.preventDefault());

// ---- the start menu ----
const LETTERS = ["#e0592a", "#e5a81f", "#6f9c2c", "#2a9c8a", "#3577c4", "#6b57c9", "#d23f5f"];
$("title").innerHTML = ["Monster", "Pile"].map((word, w) => `<span aria-hidden="true">${[...word].map((l, i) => `<i style="color:${LETTERS[(i + w * 3) % LETTERS.length]};rotate:${((i * 37) % 13) - 6}deg;top:${((i * 23) % 9) - 4}px">${l}</i>`).join("")}</span>`).join("");
function hop() { // a drop of colour reached the title
  const all = $("title").querySelectorAll("i");
  all[Math.floor(Math.random() * all.length)].animate([{ transform: "none" }, { transform: "translateY(-16px) scale(1.15, .92)" }, { transform: "translateY(3px) scale(.92, 1.1)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
}
// A pile with nothing to lose: every monster flies when it is touched.
function newToy() {
  for (;;) {
    const toy = propose({ count: 9, chains: [2], traits: { bomb: 1, frog: Math.random() < 0.5 ? 1 : 0 } }, Math.random);
    if (!toy) continue;
    level = toy;
    game = createGame({ ...toy, hearts: 3 });
    const top = $("title").getBoundingClientRect().bottom, low = innerHeight - $("doors").getBoundingClientRect().top;
    view.setLevel(level, game, false, { room: { top: top + 8, bottom: low + 34 }, hatArt: store.hat && `hat-${store.hat}` });
    return;
  }
}
function goHome() {
  if (game && !atHome && game.status !== "won") rewind(store.hype, hypeBefore);
  run = guest = skip = null;
  waiting = 0;
  armed = false;
  atHome = true;
  retune();
  save();
  document.body.className = "home";
  $("hud").hidden = $("won").hidden = true;
  $("home").hidden = false;
  const n = nextLevel(store, levels.length);
  $("play-where").textContent = `المرحلة ${n}`;
  const open = dev || starsOf(store, UNLOCK) > 0;
  $("endless").classList.toggle("shut-door", !open);
  $("endless-where").textContent = !open ? `تفتح بعد المرحلة ${UNLOCK}` : store.run ? `كمّل الكومة ${store.run.pile}` : store.endlessBest ? `رقمك ${store.endlessBest}` : "إلى متى تصمد؟";
  countGems();
  settleHype();
  newToy();
  view.point(null);
}
function tapToy(id) {
  view.squash(id);
  const events = rocket(game, id);
  const end = view.play(events, combo++, 0);
  buzz(12);
  if (game.here.size < 2) view.after(end + 0.7, () => { if (atHome) newToy(); });
  game.status = "playing";
}
$("play").onclick = () => start(nextLevel(store, levels.length) - 1);
$("endless").onclick = () => { if (dev || starsOf(store, UNLOCK)) openEndless(); else $("endless").animate([{ transform: "translateX(-7px)" }, { transform: "translateX(7px)" }, { transform: "none" }], { duration: 90, iterations: 3 }); };
$("to-map").onclick = () => openMap();
$("to-wardrobe").onclick = openWardrobe;
$("to-album").onclick = openAlbum;
$("to-shop").onclick = openShop;
$("to-shop").hidden = !hasShop;
$("doors").classList.toggle("four", hasShop);
$("home-button").onclick = goHome;
$("wardrobe").addEventListener("close", () => { if (atHome) goHome(); });
setUp(levels.length, start);

// ---- touches ----
let last = null; // where the finger was, to see a rope being cut
$("stage").addEventListener("pointerdown", (e) => {
  unlock();
  last = [e.offsetX, e.offsetY];
  if (idle >= TALK) say(lesson());
  idle = 0;
  if (skip) { const go = skip; skip = null; return go(); } // no waiting: a tap skips the ending
  if (!game || !$("won").hidden) return;
  const [x, y] = last;
  if (guest?.here && !guest.caught && guest.left > 0 && game.status === "playing" && !armed && view.pickRare(x, y)) return grab();
  const id = view.pick(x, y);
  if (id) {
    sound("touch");
    if (atHome) return tapToy(id);
    if (!armed && game.byId.get(id).trait === "swinger") { view.squash(id); return say(GUIDE.swinger, true); } // the rope, not the monster
    return tap(id);
  }
  if (!atHome) slash(x, y, x, y);
});
$("stage").addEventListener("pointermove", (e) => {
  if (!last || atHome || !e.buttons) return;
  slash(...last, e.offsetX, e.offsetY);
  last = [e.offsetX, e.offsetY];
});
for (const type of ["pointerup", "pointercancel"]) addEventListener(type, () => { last = null; });
function slash(x0, y0, x1, y1) {
  if (armed || game.status !== "playing") return;
  const id = view.cut(x0, y0, x1, y1);
  if (id) { last = null; sound("touch"); tap(id); }
}
// Safari counts the end of a touch as permission for sound, not the start.
addEventListener("pointerup", unlock);
addEventListener("click", (e) => { if (e.target.closest("button")) sound("touch"); });

// ---- buttons ----
$("restart").onclick = () => start(index);
$("won-again").onclick = () => start(index);
$("won-map").onclick = () => { goHome(); openMap(worldOf(index)); };
$("next").onclick = async () => {
  $("next").disabled = true; // a second tap while the ad opens
  await breakAd();
  $("next").disabled = false;
  // After a boss: a look at the next dream before it starts.
  if (level.boss) { const at = worldOf(index); goHome(); return openMap(Math.min(at + 1, levels.length / WORLD - 1)); }
  start(nextLevel(store, levels.length) - 1);
};

// Nobody pressed for a while: first a line, then the free monsters stretch in turn.
setInterval(() => {
  if (atHome || document.hidden || document.querySelector("dialog[open]") || game.status !== "playing" || !view.idle()) return;
  idle++;
  if (idle === TALK && !armed) say(WAITING[Math.floor(Math.random() * WAITING.length)], true);
  if (idle >= STIR && (idle - STIR) % 3 === 0) view.stir(freeMonsters(game));
}, 1000);

function placeMeter() {
  const r = $("hype").getBoundingClientRect();
  if (r.width) meterSpot = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
addEventListener("resize", () => { placeMeter(); if (atHome) goHome(); });

// ---- the background tune follows the screen ----
const PICKING = ["map", "wardrobe", "album", "menu", "shop"].map($);
function retune() { ambience(PICKING.some((d) => d.open) ? "pick" : atHome ? "home" : "play"); }
for (const d of PICKING) new MutationObserver(retune).observe(d, { attributeFilter: ["open"] });

// ---- settings and the guide book ----
$("gear").onclick = () => {
  // The guide book only shows what this player has already met.
  $("book").replaceChildren(...TRAITS.filter((t) => dev || store.met[t]).map((t) => {
    const row = document.createElement("div"), pic = document.createElement("canvas"), line = document.createElement("span");
    drawTrait(pic, t);
    line.textContent = GUIDE[t];
    row.append(pic, line);
    return row;
  }));
  $("menu").showModal();
};
function bindSwitch(id, key) {
  const paint = () => { audio[key === "sound" ? "on" : key] = store[key]; ambience(); $(id).setAttribute("aria-pressed", store[key]); };
  $(id).onclick = () => { store[key] = !store[key]; save(); paint(); };
  paint();
}
bindSwitch("sound", "sound");
bindSwitch("bed", "bed");
bindSwitch("buzz", "buzz");
$("buzz").hidden = !canBuzz; // Safari on iPhone cannot vibrate from a web page
$("fresh").onclick = () => {
  if (!confirm("نمسح المراحل والنجوم ونبدأ من جديد؟ ملابسك ومجوهراتك المشتراة تبقى.")) return;
  newPlayer();
  store.hype = newHype();
  $("menu").close();
  goHome();
};

// Safari ignores user-scalable=no, so stop pinch and double-tap zoom here.
for (const type of ["gesturestart", "dblclick"]) document.addEventListener(type, (e) => e.preventDefault());
document.addEventListener("touchmove", (e) => { if (!document.querySelector("dialog[open]")) e.preventDefault(); }, { passive: false });

// Anything explained in a level this player already finished does not need explaining again.
levels.forEach((l, i) => { if (TRAITS.includes(l.guide) && starsOf(store, i + 1)) store.met[l.guide] = true; });
goHome();
openForBusiness(countGems);
$("hud").hidden = false;
placeMeter();
$("hud").hidden = true;
if (dev) window.mp = { tap, grab, goHome, openEndless, start, view, levels, hint, store, coverersOf, ARRIVES, RARES, get game() { return game; }, get run() { return run; }, get guest() { return guest; }, set guest(g) { guest = g; } };
