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
import { ROUND_SECONDS, TAP_RADIUS, TILES, TILE_GAP, TILE_SIZE } from "./layout.js";
import { Tapped } from "./tap.js";

/** Who owns a tile: nobody, the red player, the blue player. */
export const EMPTY = 0;
export const RED = 1;
export const BLUE = 2;

/** No second player yet, so nothing is being played. */
const WAITING = 0;
/** A round is running. */
const PLAYING = 1;
/** The round is over, and the score settled it. */
const OVER = 2;
/** Sixty seconds ended level: the next tile claimed decides the round. */
const SUDDEN = 3;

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
    /** The round's own clock, in seconds, and the moment the lit tile gives up. */
    clock: f32 = 0;
    nextAt: f32 = 0;

    /** The two seats. A player keeps theirs while they stay in the match. */
    static redSeat: PlayerID = noPlayer;
    static blueSeat: PlayerID = noPlayer;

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

    /** One tick of the round: the clock, the light, and the end of the sixty seconds. */
    @simulate tick() {
        if (Sabet.redSeat === noPlayer || Sabet.blueSeat === noPlayer) {
            if (this.phase !== WAITING) {
                this.phase = WAITING;
                this.lit = -1;
                this.lastLit = -1;
                this.remaining = ROUND_SECONDS;
            }
            return;
        }
        if (this.phase === WAITING) this.begin();
        if (this.phase !== PLAYING && this.phase !== SUDDEN) return;

        this.clock += Match.deltaTime;
        if (this.phase === PLAYING) {
            this.remaining = ROUND_SECONDS - this.clock;
            if (this.remaining <= 0) {
                this.remaining = 0;
                if (this.red === this.blue) {
                    this.phase = SUDDEN;
                } else {
                    this.finish();
                    return;
                }
            }
        }
        // The light moves on when the tile is claimed (which clears it) or when its window runs out.
        if (this.lit < 0 || this.clock >= this.nextAt) this.lightNext();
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
        if (tile !== this.lit) return;
        this.tiles[tile] = e.player === Sabet.redSeat ? RED : BLUE;
        this.lastTile = tile;
        this.lastLit = tile;
        this.claims += 1;
        this.count();
        this.lit = -1;
        if (this.phase === SUDDEN) this.finish();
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
        this.clock = 0;
        this.nextAt = 0;
        this.lit = -1;
        this.lastLit = -1;
        this.remaining = ROUND_SECONDS;
        this.phase = PLAYING;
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
        this.nextAt = this.clock + this.litWindow();
    }

    /** How long a lit tile waits to be claimed before the next one lights. It shortens as the round runs. */
    litWindow(): f32 {
        const w = 1.3 - 0.85 * (this.clock / ROUND_SECONDS);
        if (w < 0.45) return 0.45;
        return w;
    }
}
