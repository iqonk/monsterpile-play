// Worker: makes the next endless pile while the player is busy with the current one, so the game never stutters.
import { endlessPile } from "./generate.js";

onmessage = ({ data: n }) => postMessage({ n, level: endlessPile(n, Math.random) });
