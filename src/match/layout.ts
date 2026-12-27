// The board's shape in world units. The match and the page both read these numbers, so the tiles the eye sees are the
// tiles the match counts. Plain literals only: simulated code may read a literal constant, not one worked out from it.
export const TILES = 4; // tiles on each side of the board
export const TILE_SIZE = 1; // one tile's width and depth
export const TILE_GAP = 0.2; // the space between two tiles
export const TILE_HEIGHT = 0.14; // how far a tile stands above the board
export const TAP_RADIUS = 0.85; // how far from a tile's middle a tap still counts for it
export const ROUND_SECONDS = 60; // how long a round lasts
