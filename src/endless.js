// The endless run: rules between piles. No drawing here.
// Three hearts for the whole run. Every press left over on a pile is a star; five stars bring a heart back.
export const HEARTS = 3, STARS = 5;

export const newRun = () => ({ pile: 1, hearts: HEARTS, stars: 0, level: null, used: {} });

// After a pile ended. Returns what happened, for the screen: { over, healed, stars }.
export function settle(run, game) {
  run.hearts = game.hearts;
  if (game.status !== "won") {
    if (game.status !== "lost") run.hearts--; // out of presses, stuck, or a full swallower
    return { over: run.hearts <= 0, healed: false, stars: 0 };
  }
  const stars = game.maxMoves - game.moves;
  run.stars += stars;
  let healed = false;
  if (run.stars >= STARS && run.hearts < HEARTS) {
    run.stars -= STARS;
    run.hearts++;
    healed = true;
  }
  run.stars = Math.min(run.stars, STARS);
  run.pile++;
  run.level = null;
  return { over: false, healed, stars };
}
