// Inside the app (iphone/, for iPhone and Android): the phone's own vibration and storage. In a browser `app` is null.
const app = globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor : null;
const android = app?.getPlatform() === "android";
const call = (plugin, method, options) => app.nativePromise(plugin, method, options).catch(() => null);

export const canBuzz = Boolean(app || globalThis.navigator?.vibrate);
// `pattern` is what navigator.vibrate takes: milliseconds on, off, on... The iPhone only knows light, medium and heavy taps.
export function vibrate(pattern) {
  if (!app) return navigator.vibrate?.(pattern);
  let at = 0;
  [pattern].flat().forEach((ms, i) => {
    if (i % 2 === 0) setTimeout(call, at, "Haptics", "impact", { style: ms > 30 ? "HEAVY" : ms > 15 ? "MEDIUM" : "LIGHT" });
    at += ms;
  });
}
// iOS may empty a web page's storage when the phone is full, so the app keeps a second copy where it stays.
export async function keep(key, value) { if (app) await call("Preferences", "set", { key, value }); }
export async function kept(key) { return app ? (await call("Preferences", "get", { key }))?.value ?? null : null; }

// Android has a back button. `fn` says whether the game had something to go back from; if not, the app steps aside (MainActivity.java).
export function onBack(fn) { if (android) globalThis.phoneBack = fn; }

// ---- the store (App Store or Google Play) and the ads ----
// On this PC (or with ?dev) both are played: no money and no real ad. The public web page has neither.
export const trial = !app && (["localhost", "127.0.0.1"].includes(globalThis.location?.hostname) || new URLSearchParams(globalThis.location?.search).has("dev"));
export const hasShop = Boolean(app) || trial;
const FULL_ID = "com.monsterpile.game."; // the products in both stores are named FULL_ID + the short name
const sale = (t) => ({ id: t.productIdentifier.replace(FULL_ID, ""), number: t.transactionId, taken: Boolean(t.revocationDate) });
// Google also reports a purchase that still waits for its money (cash, or a parent's yes). That one is not a sale yet.
const paid = (t) => !android || t.purchaseState === "1";
// On Android two questions at the same time cut each other off, so there they wait in line.
let line = Promise.resolve();
function ask(method, options) {
  const answer = android ? line.then(() => app.nativePromise("NativePurchases", method, options)) : app.nativePromise("NativePurchases", method, options);
  line = answer.catch(() => {});
  return answer;
}
const tell = (method, options) => ask(method, options).catch(() => null);

// The prices as the store writes them in the player's country: { gems150: "$0.99" }.
export async function prices(products) {
  if (trial) return Object.fromEntries(Object.entries(products).map(([id, p]) => [id, `$${p.usd}`]));
  const found = await tell("getProducts", { productIdentifiers: Object.keys(products).map((id) => FULL_ID + id), productType: "inapp" });
  return Object.fromEntries((found?.products ?? []).map((p) => [p.identifier.replace(FULL_ID, ""), p.priceString]));
}
// Google sells a gem pack again only after the old one is used up. That happens here and not when the gems arrive:
// until then the old one still tells a new phone that this player paid. Only what was handed over (acknowledged) is used up.
async function useUp(id) {
  for (const t of (await tell("getPurchases", { productType: "inapp" }))?.purchases ?? [])
    if (t.productIdentifier === FULL_ID + id && paid(t) && t.isAcknowledged) await tell("consumePurchase", { purchaseToken: t.purchaseToken });
}
// Resolves with the sale, or with why there is none: "cancelled" | "pending" | "failed". `again` = can be bought many times.
export async function buy(id, again) {
  if (trial) return { id, number: `trial-${Date.now()}`, taken: false };
  try {
    if (android && again) await useUp(id);
    return sale(await ask("purchaseProduct", { productIdentifier: FULL_ID + id, quantity: 1, autoAcknowledgePurchases: false }));
  } catch (e) {
    const why = `${e?.code} ${e?.message}`; // Apple says it in the message, Google in the code
    return /cancel/i.test(why) ? "cancelled" : /pending/i.test(why) ? "pending" : "failed";
  }
}
// Both stores repeat a sale at every start until they hear that the player got it. Google gives the money back after 3 days.
export const delivered = (number) => app && tell("finishTransaction", { transactionId: number });
export async function undelivered() { return app ? ((await tell("getUnfinishedTransactions", {}))?.transactions ?? []).filter(paid).map(sale) : []; }
export function onSale(fn) { if (app) app.addListener("NativePurchases", "transactionUpdated", (t) => { if (paid(t)) fn(sale(t)); }); }
// Everything this player ever bought and did not send back. `again` = ask the store again; Apple may want the password.
export async function owned(again) {
  if (!app) return [];
  if (again) await tell("restorePurchases", {});
  return ((await tell("getPurchases", { onlyCurrentEntitlements: false }))?.purchases ?? []).filter(paid).map(sale).filter((s) => !s.taken).map((s) => s.id);
}

// kind: "gift" = the player asked for it and gets something, "break" = between two levels.
export const loadAd = async (kind) => trial || Boolean((await call("Ads", "load", { kind }))?.ready);
export const playAd = async (kind) => Boolean((await call("Ads", "show", { kind }))?.earned);
