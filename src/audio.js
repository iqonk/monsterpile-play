// Sound effects made in code, and the humming in the background.
// The pop rises a little with every correct exit in a row (the developer's choice, 2026-12-27).
import { vibrate } from "./phone.js";

let ctx = null, out = null, noiseBuffer = null;
export const audio = { on: true, bed: true };

// Safari only starts sound from inside a touch.
export function unlock() {
  if (!ctx) {
    use(newContext());
    document.addEventListener("visibilitychange", () => document.hidden ? ctx.suspend() : wake()); // silent when the player leaves
  }
  wake();
}
const newContext = () => new (window.AudioContext ?? window.webkitAudioContext)();
// After a visit to another app or an ad, an iPhone can say the sound runs while its clock stands still, and it stays silent for good.
// So look at the clock, and when it stands still start over with a new context.
let waking = false, hushed = false;
async function wake() {
  if (hushed) return;
  ctx.resume().catch(() => {});
  ambience();
  if (waking) return;
  waking = true;
  const old = ctx, then = old.currentTime;
  await new Promise((r) => setTimeout(r, 700));
  waking = false;
  if (hushed || document.hidden || old.currentTime > then) return;
  old.close().catch(() => {});
  use(newContext());
  bed = null;
  ctx.resume().catch(() => {});
  ambience();
}
// Every sound goes through this one context (a test can hand in an offline one).
export function hush(on) { // while an ad plays
  hushed = on;
  if (ctx) on ? ctx.suspend() : wake();
}
export function use(context) {
  ctx = context;
  out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

function env(vol, dur, at, attack = 0.004) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  return g;
}
function tone(type, from, to, dur, vol, delay = 0) {
  const at = ctx.currentTime + delay, o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(env(vol, dur, at));
  o.start(at);
  o.stop(at + dur);
}
function noise(from, to, dur, vol, delay = 0, q = 1, attack) {
  const at = ctx.currentTime + delay, s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
  s.buffer = noiseBuffer;
  s.loop = true;
  b.type = "bandpass";
  b.Q.value = q;
  b.frequency.setValueAtTime(from, at);
  b.frequency.exponentialRampToValueAtTime(to, at + dur);
  s.connect(b).connect(env(vol, dur, at, attack));
  s.start(at, Math.random() * 0.5);
  s.stop(at + dur);
}

// A silly monster voice: a buzz through two moving "mouth" filters. `pitch` is a list the voice slides through.
function voice(pitch, dur, vol, [a0, a1], [b0, b1], delay = 0, rough = 0) {
  const at = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  g.gain.setValueAtTime(0, at); // held like a real voice, not struck like a pop
  g.gain.linearRampToValueAtTime(vol, at + dur * 0.15);
  g.gain.setValueAtTime(vol, at + dur * 0.65);
  g.gain.linearRampToValueAtTime(0, at + dur);
  g.connect(out);
  o.type = "sawtooth";
  pitch.forEach((f, i) => o.frequency[i ? "linearRampToValueAtTime" : "setValueAtTime"](f, at + (dur * i) / (pitch.length - 1)));
  if (rough) { // gravel for burps and grumbles
    const w = ctx.createOscillator(), depth = ctx.createGain();
    w.type = "square";
    w.frequency.value = 27;
    depth.gain.value = rough;
    w.connect(depth).connect(o.frequency);
    w.start(at);
    w.stop(at + dur);
  }
  for (const [from, to, q] of [[a0, a1, 5], [b0, b1, 9]]) {
    const b = ctx.createBiquadFilter();
    b.type = "bandpass";
    b.Q.value = q;
    b.frequency.setValueAtTime(from, at);
    b.frequency.linearRampToValueAtTime(to, at + dur);
    o.connect(b).connect(g);
  }
  o.start(at);
  o.stop(at + dur);
}
const any = (a, b) => a + Math.random() * (b - a);

// ---- the background: monsters humming, one tune for all the menus and one for playing (the developer's picks, 2026-12-28) ----
// Voices only, no instruments. Made by tools/hum.py.
const LOUD = { home: 0.24, play: 0.15 };
const PAD = 0.25; // each file repeats a little of its loop at both ends, so the cut is clean on any phone
const loaded = new Map();
let place = "home", bed = null; // bed: what plays now, { name, gain, source }

// Makes the background match the place and the switches.
export async function ambience(where = place) {
  place = where;
  const name = audio.on && audio.bed ? place : null;
  if (!ctx || name === (bed?.name ?? null)) return;
  bed?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  bed?.source?.stop(ctx.currentTime + 1);
  bed = null;
  if (!name) return;
  const mine = bed = { name, gain: ctx.createGain() };
  try {
    if (!loaded.has(name)) loaded.set(name, load(name));
    const buffer = await loaded.get(name);
    if (bed !== mine) return; // the place changed while it was loading
    mine.source = ctx.createBufferSource();
    mine.source.buffer = buffer;
    mine.source.loop = true;
    mine.source.loopStart = PAD;
    mine.source.loopEnd = PAD + Math.floor(buffer.duration / 32) * 32; // every tune is 32 or 64 seconds
    mine.gain.gain.value = 0;
    mine.gain.gain.setTargetAtTime(LOUD[name], ctx.currentTime, 0.3);
    mine.source.connect(mine.gain).connect(ctx.destination); // past the compressor, so it does not push the effects down
    mine.source.start(0, PAD);
  } catch {
    loaded.delete(name); // no network: the game goes on without it, and the next touch tries again
    if (bed === mine) bed = null;
  }
}
async function load(name) {
  const file = await fetch(`sounds/${name}.mp3`).then((r) => r.arrayBuffer());
  return new Promise((ok, no) => ctx.decodeAudioData(file, ok, no));
}

const SOUNDS = { // pop, splash, voice, angry, lit and win: the developer's picks, 2026-12-28
  touch: () => noise(500, 260, 0.05, 0.25),
  pop: (combo) => {
    const up = 1.05 ** Math.min(combo, 12);
    tone("sine", 190 * up, 520 * up, 0.11, 0.5);
    noise(1400 * up, 700, 0.05, 0.3);
  },
  splash: () => { noise(900, 260, 0.2, 1.3, 0, 1.1, 0.01); noise(2400, 800, 0.08, 0.6, 0.015); for (let i = 0; i < 4; i++) noise(any(900, 1700), 500, 0.04, 0.5, any(0.07, 0.2), 5); },
  voice: () => voice([any(95, 125), 105, 70], 0.3, 0.45, [520, 380], [1050, 800], 0, 22), // a burp
  lit: () => { noise(260, 1500, 0.55, 0.85, 0, 0.7, 0.14); tone("sine", 60, 110, 0.4, 0.5); for (let i = 0; i < 14; i++) noise(any(1500, 4000), 900, 0.018, any(0.15, 0.45), 0.2 + Math.random() * 0.6, 3); },
  angry: () => { tone("sawtooth", 130, 75, 0.26, 0.22); noise(300, 160, 0.24, 0.35); },
  heart: () => noise(3200, 900, 0.16, 0.4, 0.05, 0.7),
  inhale: (step) => noise(500, 1900 + step * 200, 0.2, 0.22, 0, 2, 0.15),
  sneeze: (step) => {
    const big = Math.min(step, 5);
    noise(2600 + big * 250, 420, 0.24 + big * 0.05, 0.6 + big * 0.12, 0, 0.6);
    tone("triangle", 260 + big * 40, 60, 0.2 + big * 0.03, 0.4 + big * 0.08);
  },
  count: () => noise(900, 1300, 0.07, 0.2, 0, 6),
  gulp: (size) => { noise(500, 2400, 0.24, 0.35, 0, 3, 0.2); noise(420 - size * 60, 150, 0.12, 0.6, 0.25, 2); },
  inflate: () => { noise(300, 1500, 0.35, 0.5, 0, 4, 0.2); tone("sine", 90, 55, 0.3, 0.5, 0.25); },
  stir: () => noise(1800, 1200, 0.06, 0.16, 0, 3),
  stuck: () => { for (let i = 0; i < 6; i++) noise(420 - i * 40, 200, 0.09, 0.4 - i * 0.04, i * 0.1, 3); },
  lost: () => { tone("sawtooth", 110, 50, 0.5, 0.25); noise(260, 90, 0.5, 0.5); },
  win: () => { for (let i = 0; i < 14; i++) noise(900 + Math.random() * 2600, 500, 0.06 + Math.random() * 0.06, 0.35, i * 0.045 + Math.random() * 0.03, 1.5); },
};

export function sound(name, arg = 0) {
  if (!audio.on || ctx?.state !== "running") return;
  SOUNDS[name]?.(arg);
}
export function buzz(pattern) {
  if (audio.buzz) vibrate(pattern);
}
