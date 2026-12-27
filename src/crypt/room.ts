// The room, and the run of rooms. One player is the dungeon master: it lights tiles and spends tricks, and takes no
// tiles itself. Everyone else is a monster, and the monsters' tiles are what the master is trying to keep down.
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
import { TAP_RADIUS, TILES, TILE_GAP, TILE_SIZE } from "../match/layout.js";
import { CryptMonster } from "./monster.js";

/** Waiting for a master and at least one monster. */
const WAITING = 0;
/** A room is being played. */
const PLAYING = 1;
/** The room is over, and the next one starts in a moment. */
const BETWEEN = 2;
/** The master held the room: the run is over. */
const HELD = 3;

/** The room was held by the master. */
const MASTER_TOOK = 1;
/** The monsters took the room and go deeper. */
const MONSTERS_TOOK = 2;

/** Sixty seconds is the hard ceiling on a room. The hand is the usual ending. */
const CEILING = 60;
/** How long the board sits on the end of a room before the next one starts. */
const BETWEEN_SECONDS = 4;
/** Seconds the light stays out after a snuff. */
const SNUFF_SECONDS = 1.2;
/** A room's bar in tiles, and how much it rises with each room after it. */
const FIRST_BAR = 6;
const BAR_STEP = 5;
/** And how much it rises for each monster beyond the first: a full room is not an automatic win for the master. */
const MONSTER_STEP = 2;
/** The first room's hand: two of each trick. Each room after it adds one, in turn. */
const FIRST_HAND = 2;

export class Crypt extends Simulated {
    /** Who owns each tile: 0, or a monster's seat number. */
    tiles: i32[] = [];
    /** What each tile is worth to whoever holds it: 1, or 2 under a lure. */
    worth: i32[] = [];
    /** Each tile's middle on the ground. The page puts its meshes here. */
    centers: Vec3[] = [];
    /** The lit tile, or -1 while the light is out. */
    lit: i32 = -1;
    /** The master's hand: tricks left of each kind. */
    snuff: i32 = FIRST_HAND;
    lure: i32 = FIRST_HAND;
    lock: i32 = FIRST_HAND;
    /** The lured tile and the seat it pays double to. */
    lureTile: i32 = -1;
    lureSeat: i32 = 0;
    /** Until when the light is out, and whether the master's next tap locks a tile instead of lighting one. */
    snuffedUntil: f32 = 0;
    lockArmed = false;
    /** Which room of the run this is, and the number of tiles the monsters must reach to take it. */
    room: i32 = 1;
    bar: i32 = FIRST_BAR;
    /** The room's clock. */
    clock: f32 = 0;
    remaining: f32 = CEILING;
    /** WAITING, PLAYING, BETWEEN or HELD. */
    phase: i32 = WAITING;
    /** MASTER_TOOK, MONSTERS_TOOK, or 0 while the room is still going. */
    outcome: i32 = 0;
    /** Every monster's tiles added up. */
    total: i32 = 0;
    /** When the next room starts, once one has ended. */
    nextAt: f32 = 0;
    /** The room whose board is on the table. Opening the same room twice keeps the board it already has. */
    openedRoom: i32 = 0;
    /** Counters, for finding out what the room is doing: how many times it has opened and ended, and which room this
     * entity is. */
    opens: i32 = 0;
    ends: i32 = 0;
    serial: i32 = 0;

    /** The master's seat. The monsters are the monster entities, counted where they are needed. */
    static master: PlayerID = noPlayer;
    /** How many room entities have been spawned in this match. */
    static spawned: i32 = 0;

    @on(Events.Started) static start() {
        Crypt.spawn({});
    }

    @on(Events.Spawned) build() {
        Crypt.spawned += 1;
        this.serial = Crypt.spawned;
        for (let i: i32 = 0; i < TILES * TILES; i++) {
            this.tiles.push(0);
            this.worth.push(0);
            this.centers.push(this.centerOf(i));
        }
    }

    /** The first player in is the master, the one who opened the room. Everyone after that is a monster. */
    @on(Events.PlayerJoined) static join(e: Events.PlayerJoined) {
        if (Crypt.master === e.player) return;
        for (const monster of CryptMonster.findAll()) {
            if (monster.owner === e.player) return; // they came back to their seat
        }
        if (Crypt.master === noPlayer) {
            Crypt.master = e.player;
            return;
        }
        let seat: i32 = 1;
        for (const monster of CryptMonster.findAll()) {
            if (monster.seat >= seat) seat = monster.seat + 1;
        }
        CryptMonster.spawn({ seat, owner: e.player });
        // A room opens on the join that completes it, never from the tick: a phase a rollback can put back would
        // otherwise open the same room again and wipe the board under the claims already made on it.
        for (const room of Crypt.findAll()) room.openIfWaiting();
    }

    @on(Events.PlayerLeft) static leave(e: Events.PlayerLeft) {
        if (Crypt.master === e.player) Crypt.master = noPlayer;
    }

    @simulate tick() {
        // A room in progress is only paused while a seat is empty, never reset: a seat that blinks for one tick (a
        // rollback, a reconnect) must not wipe a board the monsters have already taken tiles on.
        if (Crypt.master === noPlayer || this.monsterCount() === 0) return;
        // The join that completes a room spawns its monster at the end of that tick, so the room is opened on the first
        // tick that has both seats. openRoom is idempotent for a room already on the table.
        if (this.phase === WAITING) this.openIfWaiting();
        if (this.phase === PLAYING) {
            this.bar = this.barFor();
            this.clock += Match.deltaTime;
            this.remaining = CEILING - this.clock;
            if (this.remaining <= 0) {
                this.remaining = 0;
                this.endRoom();
                return;
            }
            // The hand is the room's usual clock: when it is empty, the room is over.
            if (this.snuff + this.lure + this.lock === 0) this.endRoom();
            return;
        }
        if (this.phase === BETWEEN) {
            // The room's clock stops when the room does, so the pause before the next one has its own count.
            this.clock += Match.deltaTime;
            if (this.clock >= this.nextAt) this.nextRoom();
        }
    }

    /** The master's tap moves the light, or locks a tile when the lock is armed. A monster's tap claims the lit tile.
     * A tap is a command rather than sampled input: a tap read from input can be dropped when a guest's sample arrives
     * after the host has already run its tick, and a dropped claim is a monster watching its tile not move. */
    @command touch(at: Vec3, sender?: Sender) {
        if (this.phase !== PLAYING) return;
        const who = sender!;
        const tile = this.nearest(at.x, at.z);
        if (tile < 0) return;
        if (who === Crypt.master) {
            if (this.lockArmed) {
                this.lockTile(tile);
                return;
            }
            this.lit = tile;
            return;
        }
        const monster = this.monsterOf(who);
        if (monster === null) return;
        if (tile !== this.lit) return;
        if (this.clock < this.snuffedUntil) return;
        this.takeTile(tile, monster.seat);
    }

    /** Puts the light out for a moment. Nobody can claim while it is out. */
    @command snuffLight(sender?: Sender) {
        if (!this.masterTurn(sender!)) return;
        if (this.snuff <= 0) return;
        this.snuff -= 1;
        this.snuffedUntil = this.clock + SNUFF_SECONDS;
    }

    /** Makes the lit tile worth double to one monster and nothing to the others. */
    @command lureTo(seat: i32, sender?: Sender) {
        if (!this.masterTurn(sender!)) return;
        if (this.lure <= 0 || this.lit < 0) return;
        let found = false;
        for (const monster of CryptMonster.findAll()) {
            if (monster.seat === seat) found = true;
        }
        if (!found) return;
        this.lure -= 1;
        this.lureTile = this.lit;
        this.lureSeat = seat;
    }

    /** Arms the lock: the master's next tap takes a tile back off the monsters. */
    @command armLock(sender?: Sender) {
        if (!this.masterTurn(sender!)) return;
        if (this.lock <= 0) return;
        this.lockArmed = true;
    }

    /** Starts the run again from its first room, once the master has held one. */
    @command newRun(sender?: Sender) {
        // Not masterTurn: that one wants a room being played, and a new run is asked for after the run has ended.
        if (sender! !== Crypt.master) return;
        if (this.phase !== HELD) return;
        for (const monster of CryptMonster.findAll()) monster.carried = 0;
        this.room = 1;
        this.openedRoom = 0;
        this.bar = FIRST_BAR;
        this.openRoom();
    }

    /** The bar for this room: a share of the board, higher in a deeper room and higher with more monsters in it. */
    barFor(): i32 {
        return FIRST_BAR + BAR_STEP * (this.room - 1) + MONSTER_STEP * (this.monsterCount() - 1);
    }

    /** How many monsters are in the room. */
    monsterCount(): i32 {
        let count: i32 = 0;
        for (const monster of CryptMonster.findAll()) count += 1;
        return count;
    }

    /** The master's seat, and whether it is this sender's turn to act. */
    masterTurn(who: PlayerID): boolean {
        if (who !== Crypt.master) return false;
        if (this.phase !== PLAYING) return false;
        return true;
    }

    /** The monster at a player's seat, or null. */
    monsterOf(player: PlayerID): CryptMonster | null {
        for (const monster of CryptMonster.findAll()) {
            if (monster.owner === player) return monster;
        }
        return null;
    }

    /** A monster takes the lit tile. A lured tile pays the lured seat double and everyone else nothing. */
    takeTile(tile: i32, seat: i32) {
        let value: i32 = 1;
        if (tile === this.lureTile) {
            value = seat === this.lureSeat ? 2 : 0;
            this.lureTile = -1;
            this.lureSeat = 0;
        }
        this.tiles[tile] = seat;
        this.worth[tile] = value;
        this.lit = -1;
        this.count();
    }

    /** Takes a tile back off whoever holds it. The lock's work, once the master has armed it. */
    lockTile(tile: i32) {
        // A lock spent on an empty tile is wasted, and it lets go: an armed lock that never disarms would turn every
        // later tap of the master's into another lock.
        if (this.tiles[tile] === 0) {
            this.lockArmed = false;
            return;
        }
        this.tiles[tile] = 0;
        this.worth[tile] = 0;
        this.lock -= 1;
        this.lockArmed = false;
        this.count();
    }

    /** Adds up the room: every monster's tiles, and the room's total. */
    count() {
        let total: i32 = 0;
        for (let i: i32 = 0; i < this.tiles.length; i++) {
            if (this.tiles[i] !== 0) total += this.worth[i];
        }
        this.total = total;
        for (const monster of CryptMonster.findAll()) {
            let score: i32 = 0;
            for (let i: i32 = 0; i < this.tiles.length; i++) {
                if (this.tiles[i] === monster.seat) score += this.worth[i];
            }
            monster.score = score;
        }
    }

    /** Opens the first room once a master and a monster are both in. */
    openIfWaiting() {
        if (this.phase !== WAITING) return;
        if (Crypt.master === noPlayer) return;
        if (this.monsterCount() === 0) return;
        this.openRoom();
    }

    /** Opens a room. Opening the room that is already open only restarts its clock, so a stray reopen cannot wipe a
     * board the monsters have taken tiles on. */
    openRoom() {
        this.opens += 1;
        const fresh = this.openedRoom !== this.room;
        if (fresh) {
            for (let i: i32 = 0; i < this.tiles.length; i++) {
                this.tiles[i] = 0;
                this.worth[i] = 0;
            }
        }
        this.openedRoom = this.room;
        this.lit = -1;
        this.lureTile = -1;
        this.lureSeat = 0;
        this.snuffedUntil = 0;
        this.lockArmed = false;
        this.clock = 0;
        this.remaining = CEILING;
        this.total = 0;
        this.outcome = 0;
        this.phase = PLAYING;
        this.bar = this.barFor();
        if (fresh) {
            this.dealHand();
            for (const monster of CryptMonster.findAll()) monster.score = 0;
        } else {
            this.count();
        }
    }

    /** The hand for this room: two of each trick in the first, and one more for each room after it. */
    dealHand() {
        this.snuff = FIRST_HAND;
        this.lure = FIRST_HAND;
        this.lock = FIRST_HAND;
        for (let room: i32 = 2; room <= this.room; room++) {
            const which = room - 1;
            if (which % 3 === 1) this.snuff += 1;
            else if (which % 3 === 2) this.lure += 1;
            else this.lock += 1;
        }
    }

    /** The room is over: the bar decides whether the master held it or the monsters took it. */
    endRoom() {
        this.ends += 1;
        this.count();
        this.lit = -1;
        this.lockArmed = false;
        this.remaining = 0;
        if (this.total >= this.bar) {
            this.outcome = MONSTERS_TOOK;
            this.phase = BETWEEN;
            this.nextAt = this.clock + BETWEEN_SECONDS;
        } else {
            this.outcome = MASTER_TOOK;
            this.phase = HELD;
            for (const monster of CryptMonster.findAll()) monster.carried = 0;
        }
    }

    /** The monsters took the room: they carry their tiles out of it, and the next room is deeper and harder. */
    nextRoom() {
        for (const monster of CryptMonster.findAll()) monster.carried += monster.score;
        this.room += 1;
        this.bar += BAR_STEP;
        this.openRoom();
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
}
