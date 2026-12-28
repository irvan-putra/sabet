// The match. Every machine runs this the same way, tick by tick: the tiles, the light, the clock and the score all live
// here, and the page only draws them. A tap is a command, so the host decides which tap came first.
import {
    command,
    Events,
    Match,
    noPlayer,
    on,
    simulate,
    Simulated,
    Vec3,
    type f32,
    type i32,
    type PlayerID,
    type Sender,
} from "@purrnet/cheetah";
import { ROUND_SECONDS, SUDDEN_AFTER_FLOOR, SUDDEN_FLOOR, SUDDEN_RAMP, TAP_RADIUS, TILES, TILE_GAP, TILE_SIZE } from "./layout.js";
import { Tapped } from "./tap.js";
import { EASY_MISS, EASY_REACTION, FEINTER, HARD_MISS, HARD_REACTION, NORMAL_MISS, NORMAL_REACTION, RUSHER, WAITER } from "./bot.js";

/** Who owns a tile: nobody, the red player, the blue player. */
export const EMPTY = 0;
export const RED = 1;
export const BLUE = 2;

/** The players are in and the countdown that opens a round is running. */
export const COUNTING = 4;
/** No second player yet, so nothing is being played. */
export const WAITING = 0;
/** A round is running. */
export const PLAYING = 1;
/** The round is over, and the score settled it. */
export const OVER = 2;
/** A round that ended level: the next tile claimed decides it. */
export const SUDDEN = 3;

/** The board and the round: one entity holds both. */
export class Sabet extends Simulated {
    /** Who owns each tile: EMPTY, RED or BLUE. */
    tiles: i32[] = [];
    /** Each tile's middle on the ground, in the same order as `tiles`. The page puts its meshes here. */
    centers: Vec3[] = [];
    /** The lit tile, or -1 while none is. */
    lit: i32 = -1;
    /**
     * The tile the light was on last, claimed or timed out, so the next one is never the same tile. Kept apart from
     * `lit` because a claim clears `lit` before the next light is chosen, and the tile that was just taken is exactly
     * the one that must not come straight back.
     */
    lastLit: i32 = -1;
    /** Each bot's aim on the lit tile: when it goes for it, and whether it lets this one by. */
    botAimRed: i32 = -1;
    botReadyRed: f32 = 0;
    botMissedRed = false;
    botAimBlue: i32 = -1;
    botReadyBlue: f32 = 0;
    botMissedBlue = false;
    /** When the lit tile lit, and every claim of the round: tile, side, when, and how long it waited. Centiseconds. */
    litAt: f32 = 0;
    logTile: i32[] = [];
    logSide: i32[] = [];
    logAt: i32[] = [];
    logWait: i32[] = [];
    /** Seconds left of the countdown before a round. */
    countdown: f32 = 0;
    /** Seconds left in the round. */
    remaining: f32 = ROUND_SECONDS;
    /** WAITING, PLAYING, OVER or SUDDEN. */
    phase: i32 = WAITING;
    /** RED, BLUE, or EMPTY for a draw, once the round is over. */
    winner: i32 = EMPTY;
    /** How many tiles each side owns. */
    red: i32 = 0;
    blue: i32 = 0;
    /** How many tiles have been claimed, and which one last, so the page can flash it. */
    claims: i32 = 0;
    lastTile: i32 = -1;
    /** The round clock when sudden death began, so the ramp knows how far into it the round is. */
    suddenStart: f32 = 0;
    /** The round's own clock, in seconds, and the moment the lit tile gives up. */
    clock: f32 = 0;
    nextAt: f32 = 0;

    /** The two seats. A player keeps theirs while they stay in the match. */
    static redSeat: PlayerID = noPlayer;
    static blueSeat: PlayerID = noPlayer;
    /** The bot in each seat: -1 for none, or the style it plays. `botSide` is the side a bot holds, for the page. */
    static botRed: i32 = -1;
    static botBlue: i32 = -1;
    static botSide: i32 = 0;

    /** The match started, before anyone joined: the board is the match's, not a player's. */
    @on(Events.Started) static start() {
        Sabet.spawn({});
    }

    /** Builds the sixteen tiles and where each one sits. The page draws from `centers`, so there is one layout. */
    @on(Events.Spawned) build() {
        for (let i: i32 = 0; i < TILES * TILES; i++) {
            this.tiles.push(EMPTY);
            this.centers.push(this.centerOf(i));
        }
    }

    /** The first player takes red, the second blue. A player who comes back keeps the seat they had. */
    @on(Events.PlayerJoined) static join(e: Events.PlayerJoined) {
        if (Sabet.redSeat === e.player || Sabet.blueSeat === e.player) return;
        if (Sabet.redSeat === noPlayer) Sabet.redSeat = e.player;
        else if (Sabet.blueSeat === noPlayer) Sabet.blueSeat = e.player;
    }

    @on(Events.PlayerLeft) static leave(e: Events.PlayerLeft) {
        if (Sabet.redSeat === e.player) Sabet.redSeat = noPlayer;
        if (Sabet.blueSeat === e.player) Sabet.blueSeat = noPlayer;
    }

    /** One tick of the round: the clock, the light, and the end of the round. */
    /** Both seats taken, by a player or by a bot. */
    seated(): boolean {
        const red = Sabet.redSeat !== noPlayer || Sabet.botRed >= 0;
        const blue = Sabet.blueSeat !== noPlayer || Sabet.botBlue >= 0;
        return red && blue;
    }

    @simulate tick() {
        if (!this.seated()) {
            if (this.phase !== WAITING) {
                this.phase = WAITING;
                this.lit = -1;
                this.lastLit = -1;
                this.remaining = ROUND_SECONDS;
            }
            return;
        }
        // A round opens on a countdown, never on the clock already running before the other player is in.
        if (this.phase === WAITING) {
            this.begin();
            return;
        }
        if (this.phase === COUNTING) {
            this.countdown -= Match.deltaTime;
            if (this.countdown <= 0) {
                this.countdown = 0;
                this.phase = PLAYING;
                this.clock = 0;
                this.remaining = ROUND_SECONDS;
                this.lit = -1;
            }
            return;
        }
        if (this.phase !== PLAYING && this.phase !== SUDDEN) return;

        this.clock += Match.deltaTime;
        if (this.phase === PLAYING) {
            this.remaining = ROUND_SECONDS - this.clock;
            if (this.remaining <= 0) {
                this.remaining = 0;
                if (this.red === this.blue) {
                    this.phase = SUDDEN;
                    this.suddenStart = this.clock;
                } else {
                    this.finish();
                    return;
                }
            }
        }
        // A round that is still level once the floor has had its stretch ends as a draw rather than waiting for a tap.
        if (this.phase === SUDDEN) {
            const floorAt: f32 = (0.45 - SUDDEN_FLOOR) / SUDDEN_RAMP;
            if (this.clock - this.suddenStart >= floorAt + SUDDEN_AFTER_FLOOR) {
                this.finish();
                return;
            }
        }
        // The light moves on when the tile is claimed (which clears it) or when its window runs out.
        if (this.lit < 0 || this.clock >= this.nextAt) this.lightNext();
        this.runBot();
    }

    /**
     * A player tapped the board (src/match/tap.ts). `at` is where on the ground it landed, and the board finds the tile
     * nearest to it, so a tap just off a tile still counts. Only the lit tile can be claimed, and of two taps in one
     * tick the first in the tick's order takes it, on every machine alike.
     */
    @on(Tapped) claim(e: Tapped) {
        if (this.phase !== PLAYING && this.phase !== SUDDEN) return;
        if (e.player !== Sabet.redSeat && e.player !== Sabet.blueSeat) return;
        const tile = this.nearest(e.at.x, e.at.z);
        this.take(tile, e.player === Sabet.redSeat ? RED : BLUE);
    }

    /** One tap, resolved: the lit tile only, and the first tap of a tick takes it. A bot's claim comes through here too. */
    take(tile: i32, side: i32) {
        if (tile !== this.lit) return;
        this.logTile.push(tile);
        this.logSide.push(side);
        this.logAt.push(Math.floor(this.clock * 100));
        this.logWait.push(Math.floor((this.clock - this.litAt) * 100));
        this.tiles[tile] = side;
        this.lastTile = tile;
        this.lastLit = tile;
        this.claims += 1;
        this.count();
        this.lit = -1;
        if (this.phase === SUDDEN) this.finish();
    }

    /**
     * The bots play one tile at a time: each decides as soon as a tile lights, waits its reaction time, and lets a share
     * of tiles go by. The numbers come from its style, and a style never changes during a round.
     */
    runBot() {
        if (Sabet.botRed >= 0) this.runBotSide(RED, Sabet.botRed);
        if (Sabet.botBlue >= 0) this.runBotSide(BLUE, Sabet.botBlue);
    }

    runBotSide(side: i32, style: i32) {
        if (this.lit < 0) return;
        const aimed = side === RED ? this.botAimRed : this.botAimBlue;
        if (aimed !== this.lit) {
            let reaction = this.reactionFor(style);
            let miss = this.missFor(style);
            // The feinter comes out fast on every fourth tile and otherwise hangs back.
            if (style === FEINTER) {
                if (this.claims % 4 === 0) {
                    reaction = 0.2;
                    miss = 0.15;
                } else {
                    reaction = 0.6;
                    miss = 0.04;
                }
            }
            const ready = this.clock + reaction + Math.random() * 0.1;
            const missed = Math.random() < miss;
            if (side === RED) {
                this.botAimRed = this.lit;
                this.botReadyRed = ready;
                this.botMissedRed = missed;
            } else {
                this.botAimBlue = this.lit;
                this.botReadyBlue = ready;
                this.botMissedBlue = missed;
            }
            return;
        }
        if (side === RED ? this.botMissedRed : this.botMissedBlue) return;
        if (this.clock < (side === RED ? this.botReadyRed : this.botReadyBlue)) return;
        this.take(this.lit, side);
    }

    /** How long a style waits after a tile lights. */
    reactionFor(style: i32): f32 {
        if (style === RUSHER) return HARD_REACTION;
        if (style === WAITER) return EASY_REACTION;
        if (style === FEINTER) return 0.3;
        return NORMAL_REACTION;
    }

    /** The share of tiles a style lets go by. */
    missFor(style: i32): f32 {
        if (style === RUSHER) return HARD_MISS;
        if (style === WAITER) return EASY_MISS;
        if (style === FEINTER) return 0.15;
        return NORMAL_MISS;
    }

    /** Starts a solo round against the bot. The player takes red and the bot blue. */
    @command playBot(style: i32, sender?: Sender) {
        Sabet.redSeat = sender!;
        Sabet.blueSeat = noPlayer;
        Sabet.botRed = -1;
        Sabet.botBlue = style;
        Sabet.botSide = BLUE;
        this.begin();
    }

    /** Two bots, one a side: for running matches headlessly to see how the styles differ. */
    @command playBots(styleRed: i32, styleBlue: i32, sender?: Sender) {
        Sabet.redSeat = noPlayer;
        Sabet.blueSeat = noPlayer;
        Sabet.botRed = styleRed;
        Sabet.botBlue = styleBlue;
        Sabet.botSide = BLUE;
        this.begin();
    }

    /** Starts another round after one has ended. Either player may ask for it. */
    @command again(sender?: Sender) {
        const who = sender!;
        if (who !== Sabet.redSeat && who !== Sabet.blueSeat) return;
        if (this.phase !== OVER) return;
        this.begin();
    }

    /** Where tile `i` sits, row by row from the far edge to the near one. */
    centerOf(i: i32): Vec3 {
        const step = TILE_SIZE + TILE_GAP;
        const half = (TILES - 1) / 2;
        const row = Math.floor(i / TILES);
        const col = i - row * TILES;
        return new Vec3((col - half) * step, 0, (row - half) * step);
    }

    /** The tile nearest the ground point (x, z), or -1 when the tap landed away from the board. */
    nearest(x: f32, z: f32): i32 {
        let best: i32 = -1;
        let bestDist: f32 = TAP_RADIUS * TAP_RADIUS;
        for (let i: i32 = 0; i < this.centers.length; i++) {
            const c = this.centers[i];
            const dx = x - c.x;
            const dz = z - c.z;
            const d = dx * dx + dz * dz;
            if (d <= bestDist) {
                bestDist = d;
                best = i;
            }
        }
        return best;
    }

    /** Adds up who owns what. The score is the board, so a tile claimed from the other side moves the score with it. */
    count() {
        let red: i32 = 0;
        let blue: i32 = 0;
        for (let i: i32 = 0; i < this.tiles.length; i++) {
            if (this.tiles[i] === RED) red += 1;
            else if (this.tiles[i] === BLUE) blue += 1;
        }
        this.red = red;
        this.blue = blue;
    }

    /** Clears the board and starts the clock. */
    begin() {
        for (let i: i32 = 0; i < this.tiles.length; i++) this.tiles[i] = EMPTY;
        this.red = 0;
        this.blue = 0;
        this.winner = EMPTY;
        this.claims = 0;
        this.lastTile = -1;
        this.logTile.length = 0;
        this.logSide.length = 0;
        this.logAt.length = 0;
        this.logWait.length = 0;
        this.botAimRed = -1;
        this.botAimBlue = -1;
        this.clock = 0;
        this.nextAt = 0;
        this.lit = -1;
        this.lastLit = -1;
        this.remaining = ROUND_SECONDS;
        this.suddenStart = 0;
        this.countdown = 3;
        this.phase = COUNTING;
    }

    /** Ends the round: most tiles wins. */
    finish() {
        this.lit = -1;
        this.remaining = 0;
        this.phase = OVER;
        this.count();
        if (this.red > this.blue) this.winner = RED;
        else if (this.blue > this.red) this.winner = BLUE;
        else this.winner = EMPTY;
    }

    /**
     * Lights a tile that is not the one the light was on last, so the same tile never lights twice running: not after
     * its window runs out, and not after it was claimed, which is the case the old guard against `lit` missed because
     * a claim had already cleared it.
     */
    lightNext() {
        let next: i32 = Math.floor(Math.random() * (TILES * TILES));
        if (next === this.lastLit) next += 1;
        if (next >= TILES * TILES) next = 0;
        this.lastLit = next;
        this.lit = next;
        this.litAt = this.clock;
        this.nextAt = this.clock + this.litWindow();
    }

    /**
     * How long a lit tile waits to be claimed before the next one lights. It shortens as the round runs, and in sudden
     * death it keeps shortening so a round that ended level cannot sit there: the window is the board's, not a player's,
     * so both seats feel exactly the same tightening, tile for tile.
     *
     * The shape is linear: SUDDEN_RAMP off the window every second of sudden death, from the round's own floor of 0.45s
     * to SUDDEN_FLOOR, which it then holds. Linear because both players can feel the same step from one tile to the next
     * and neither is surprised by a cliff; the floor because a window much under 0.30s is shorter than a fast tap plus
     * the phone's own input delay, so the tile would move on before anyone could take it and the round would never end.
     * 0.30s is still playable: the fastest bot reacts in 0.24s and a quick human is around 0.25s.
     *
     * The floor is not the end of the round. Once the window has been at the floor for SUDDEN_AFTER_FLOOR seconds with
     * nobody claiming, the round ends level: a defined finish instead of a room that waits forever, and the one route
     * that makes the draw card reachable.
     */
    litWindow(): f32 {
        let w = 1.3 - 0.85 * (this.clock / ROUND_SECONDS);
        if (w < 0.45) w = 0.45;
        if (this.phase === SUDDEN) {
            w = 0.45 - SUDDEN_RAMP * (this.clock - this.suddenStart);
            if (w < SUDDEN_FLOOR) w = SUDDEN_FLOOR;
        }
        return w;
    }

}
