// The bot's three settings, in plain numbers. Reaction is how long it takes to go for a tile after it lights; miss is
// the share of tiles it lets go by. Nothing here learns anything: it is the same two numbers every tile.
export const EASY_REACTION = 0.55;
export const EASY_MISS = 0.35;
export const NORMAL_REACTION = 0.36;
export const NORMAL_MISS = 0.16;
export const HARD_REACTION = 0.25;
export const HARD_MISS = 0.06;

/** The ways a bot can play. Two bots with different styles should read differently in a match record. */
export const STEADY = 0;
export const RUSHER = 1;
export const WAITER = 2;
export const FEINTER = 3;
