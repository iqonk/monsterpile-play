// Inside the iPhone app (iphone/): the phone's own vibration and storage. In a browser `app` is null.
const app = globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor : null;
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

// ---- the App Store and the ads ----
// On this PC (or with ?dev) both are played: no money and no real ad. The public web page has neither.
export const trial = !app && (["localhost", "127.0.0.1"].includes(globalThis.location?.hostname) || new URLSearchParams(globalThis.location?.search).has("dev"));
export const hasShop = Boolean(app) || trial;
const FULL_ID = "com.monsterpile.game."; // the products in App Store Connect are named FULL_ID + the short name
const sale = (t) => ({ id: t.productIdentifier.replace(FULL_ID, ""), number: t.transactionId, taken: Boolean(t.revocationDate) });

// The prices as Apple writes them in the player's country: { gems150: "$0.99" }.
export async function prices(products) {
  if (trial) return Object.fromEntries(Object.entries(products).map(([id, p]) => [id, `$${p.usd}`]));
  const found = await call("NativePurchases", "getProducts", { productIdentifiers: Object.keys(products).map((id) => FULL_ID + id), productType: "inapp" });
  return Object.fromEntries((found?.products ?? []).map((p) => [p.identifier.replace(FULL_ID, ""), p.priceString]));
}
// Resolves with the sale, or with why there is none: "cancelled" | "pending" | "failed".
export async function buy(id) {
  if (trial) return { id, number: `trial-${Date.now()}`, taken: false };
  try {
    return sale(await app.nativePromise("NativePurchases", "purchaseProduct", { productIdentifier: FULL_ID + id, quantity: 1, autoAcknowledgePurchases: false }));
  } catch (e) {
    return /cancel/i.test(e?.message) ? "cancelled" : /pending/i.test(e?.message) ? "pending" : "failed";
  }
}
// Apple repeats a sale at every start until it hears that the player got it.
export const delivered = (number) => app && call("NativePurchases", "finishTransaction", { transactionId: number });
export async function undelivered() { return app ? ((await call("NativePurchases", "getUnfinishedTransactions", {}))?.transactions ?? []).map(sale) : []; }
export function onSale(fn) { if (app) app.addListener("NativePurchases", "transactionUpdated", (t) => fn(sale(t))); }
// Everything this player ever bought and did not send back. `ask` = ask Apple again, which may want the password.
export async function owned(ask) {
  if (!app) return [];
  if (ask) await call("NativePurchases", "restorePurchases", {});
  return ((await call("NativePurchases", "getPurchases", { onlyCurrentEntitlements: false }))?.purchases ?? []).map(sale).filter((s) => !s.taken).map((s) => s.id);
}

// kind: "gift" = the player asked for it and gets something, "break" = between two levels.
export const loadAd = async (kind) => trial || Boolean((await call("Ads", "load", { kind }))?.ready);
export const playAd = async (kind) => Boolean((await call("Ads", "show", { kind }))?.earned);
