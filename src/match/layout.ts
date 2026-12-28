// The board's shape in world units. The match and the page both read these numbers, so the tiles the eye sees are the
// tiles the match counts. Plain literals only: simulated code may read a literal constant, not one worked out from it.
export const TILES = 4; // tiles on each side of the board
export const TILE_SIZE = 1; // one tile's width and depth
export const TILE_GAP = 0.2; // the space between two tiles
export const TILE_HEIGHT = 0.14; // how far a tile stands above the board
export const TAP_RADIUS = 0.85; // how far from a tile's middle a tap still counts for it
export const ROUND_SECONDS = 30; // how long a round lasts
// Sudden death: the lit window tightens by this much every second, down to a floor it holds.
export const SUDDEN_RAMP = 0.015; // seconds off the window, per second of sudden death
export const SUDDEN_FLOOR = 0.3; // the window sudden death never goes below
// And how long the round is given at that floor before it is called a draw: ten seconds is about thirty-three tiles,
// which is more than enough for either player to take one, so a round that is still level after it is genuinely
// undecided rather than merely slow.
export const SUDDEN_AFTER_FLOOR = 10.0; // seconds at the floor before a level round ends as a draw
