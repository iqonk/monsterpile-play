// The excitement meter: rules only, no drawing. It never depends on time.
// Every monster that flies fills it, a chain fills it faster, a mistake empties it.
// Full = the screen is on fire for the next few presses.
export const FULL = 20, FIRE = 5;

export const newHype = () => ({ points: 0, fire: 0 });

// After one press. Returns what changed for the screen: "lit" | "cooled" | "lost" | null.
export function feel(hype, flew, mistake) {
  if (mistake) {
    const had = hype.points > 0;
    hype.points = hype.fire = 0;
    return had ? "lost" : null;
  }
  if (hype.fire > 0) {
    hype.fire--;
    hype.points = (FULL * hype.fire) / FIRE;
    return hype.fire ? null : "cooled";
  }
  hype.points += Math.max(1, flew * 2 - 1); // 1 alone = 1, a chain of 4 = 7
  if (hype.points < FULL) return null;
  hype.points = FULL;
  hype.fire = FIRE;
  return "lit";
}

// Restarting a level gives back nothing: neither what was earned in it nor what a mistake took.
export function rewind(hype, before) {
  hype.points = Math.min(hype.points, before.points);
  hype.fire = Math.min(hype.fire, before.fire);
}
