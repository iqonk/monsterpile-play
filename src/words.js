// The words of the game. Each language is one file, lang-xx.js, with the same keys as lang-en.js; {n} is a number or a name.
export const LANGUAGES = {
  en: "English", ar: "العربية", es: "Español", pt: "Português", fr: "Français", de: "Deutsch", it: "Italiano", tr: "Türkçe",
  ru: "Русский", id: "Bahasa Indonesia", hi: "हिन्दी", ja: "日本語", ko: "한국어", zh: "简体中文", tw: "繁體中文",
};
const RTL = ["ar"];

// The first language of the phone that the game speaks; English when there is none.
export function phoneLanguage(wanted = navigator.languages ?? [navigator.language]) {
  for (const tag of wanted) {
    const [first, ...rest] = tag.toLowerCase().split(/[-_]/);
    if (first === "zh") return rest.some((r) => ["hant", "tw", "hk", "mo"].includes(r)) && !rest.includes("hans") ? "tw" : "zh";
    if (LANGUAGES[first]) return first;
  }
  return "en";
}

export let T = null; // the words of the language now on screen
export const fill = (text, n) => text.replaceAll("{n}", n);

// Loads a language and writes it on everything that never changes. `data-t` is the text, `data-say` is for screen readers.
export async function speak(code) {
  if (!LANGUAGES[code]) code = "en";
  T = (await import(`./lang-${code}.js`)).default;
  document.documentElement.lang = code === "tw" ? "zh-Hant" : code === "zh" ? "zh-Hans" : code;
  document.documentElement.dir = RTL.includes(code) ? "rtl" : "ltr";
  for (const e of document.querySelectorAll("[data-t]")) e.textContent = T[e.dataset.t];
  for (const e of document.querySelectorAll("[data-say]")) e.setAttribute("aria-label", T[e.dataset.say]);
  return code;
}
