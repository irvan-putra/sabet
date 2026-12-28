// The room's page: the dungeon master lights tiles and spends tricks, the monsters claim what is lit. The match is
// src/crypt/room.ts; this file only draws it and sends the master's three tricks.
import * as THREE from "three";
import { Vec3 } from "@purrnet/cheetah";
import { Session } from "@purrnet/cheetah";
import { Simulation } from "@purrnet/three";
import { game } from "../game/game.js";
import "../ui/shell.css";
import { mountLobby } from "../ui/lobby.js";
import { createBoard, type BoardView } from "../view/board.js";
import { createStage, fitStage } from "../view/stage.js";
import { CREAM, FUR, UNCLAIMED, WARM } from "../view/munyuk.js";
import { CryptMonster } from "./monster.js";
import { mountPanel } from "./panel.js";
import { Crypt } from "./room.js";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const frame = document.querySelector<HTMLElement>("#frame")!;

// A little further back than the tap race: the room has a score row above the board, and a row of monsters and the
// hand below it, and the monsters' chips need a gap of their own between the plate and the hand.
const stage = createStage(canvas, 1.26);

// Player-hosted, as the tap race is: whoever opens the room runs it, and the others join with the code.
const sim = await Simulation.load(game, { scene: stage.scene, canvas, hosting: "player-hosted" });

// The match can hold more than one room across a session (a local match, then the room that is opened); the one on the
// table is the last one spawned.
const roomOf = () => {
    const rooms = sim.entities(Crypt);
    return rooms[rooms.length - 1];
};
const monstersOf = () => sim.entities(CryptMonster);

/**
 * A monster's colour, by seat. Seat 0 is nobody. The first three are the monkey's own fur, cream and warm tone; the
 * last two are the same family one step out, because five monsters have to be told apart on a warm board and the
 * sprite only carries four tones.
 */
const SEAT_COLOURS = [UNCLAIMED, FUR, CREAM, WARM, "#b4553a", "#97a05a"];
const PALETTE = SEAT_COLOURS.map((hex) => parseInt(hex.slice(1), 16));

const role = (): string => {
    if (Crypt.master === 0 || sim.status.player === 0) return "";
    return Crypt.master === sim.status.player ? "master" : "monster";
};

let boardView: BoardView | null = null;
const panel = mountPanel(
    frame,
    () => roomOf()?.snuffLight(),
    (seat) => roomOf()?.lureTo(seat),
    () => roomOf()?.armLock(),
    () => roomOf()?.newRun(),
);
// The room is not the tap race, and its first screen must not describe one. One player runs it and spends the hand;
// everyone else is a monster taking what is lit; the number under the plate is the most tiles they may take and still
// lose the room.
const lobby = mountLobby(
    frame,
    "One player runs the room and spends the hand; everyone else is a monster, taking what is lit. The number under the plate is the most tiles the monsters can take before the room beats them.",
);

// A tap is a command: one press, and where on the tiles it landed. The room decides what it did.
const pointer = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const tileTop = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.14);
const landing = new THREE.Vector3();
canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, stage.camera);
    if (!raycaster.ray.intersectPlane(tileTop, landing)) return;
    roomOf()?.touch(new Vec3(landing.x, 0.14, landing.z));
});

rendererLoop();

function rendererLoop(): void {
    let time = 0;
    let last = performance.now();
    stage.renderer.setAnimationLoop(() => {
        const now = performance.now();
        time += Math.min(0.1, (now - last) / 1000);
        last = now;

        fitStage(stage, canvas);
        sim.frame();

        const room = roomOf();
        if (room) {
            if (!boardView) {
                boardView = createBoard(room.centers, PALETTE);
                stage.scene.add(boardView.group);
            }
            boardView.show({ tiles: room.tiles, lit: room.clock < room.snuffedUntil ? -1 : room.lit }, time);
            panel.update({
                room: room.room,
                bar: room.bar,
                total: room.total,
                remaining: room.remaining,
                phase: room.phase,
                outcome: room.outcome,
                role: role(),
                snuff: room.snuff,
                lure: room.lure,
                lock: room.lock,
                lockArmed: room.lockArmed,
                snuffed: room.clock < room.snuffedUntil,
                lured: room.lureTile >= 0,
                monsters: monstersOf().map((monster) => ({
                    seat: monster.seat,
                    score: monster.score,
                    carried: monster.carried,
                    colour: SEAT_COLOURS[monster.seat] ?? SEAT_COLOURS[1],
                })),
            });
        }
        // Two players is a room: a master and one monster. The lobby stays up until both are in.
        lobby(Session.players.length < 2 ? 1 : 2, 0);
        stage.renderer.render(stage.scene, stage.camera);
    });
}

// Only while developing: a two-page browser check reads and taps through this, and a build leaves it out.
if (import.meta.env.DEV) {
    const screenPoint = (x: number, y: number, z: number): { x: number; y: number } => {
        const point = new THREE.Vector3(x, y, z).project(stage.camera);
        const rect = canvas.getBoundingClientRect();
        return {
            x: rect.left + (point.x * 0.5 + 0.5) * rect.width,
            y: rect.top + (-point.y * 0.5 + 0.5) * rect.height,
        };
    };
    (window as unknown as Record<string, unknown>).sabet = {
        state: () => {
            const room = roomOf();
            if (!room) return null;
            return {
                room: room.room,
                bar: room.bar,
                total: room.total,
                serial: room.serial,
                opens: room.opens,
                ends: room.ends,
                tiles: Array.from(room.tiles),
                lit: room.lit,
                phase: room.phase,
                outcome: room.outcome,
                remaining: room.remaining,
                snuff: room.snuff,
                lure: room.lure,
                lock: room.lock,
                lockArmed: room.lockArmed,
                snuffed: room.clock < room.snuffedUntil,
                lureTile: room.lureTile,
                lureSeat: room.lureSeat,
                monsters: monstersOf().map((m) => ({ seat: m.seat, score: m.score, carried: m.carried })),
            };
        },
        role,
        buttons: () => Array.from(document.querySelectorAll("#panel .hand button")).map((b) => `${b.textContent}:${(b as HTMLButtonElement).disabled}`),
        rooms: () => sim.entities(Crypt).length,
        players: () => Session.players.length,
        room: () => Session.room,
        center: (i: number) => roomOf()?.centers[i] ?? null,
        onScreen: (i: number) => {
            const center = roomOf()?.centers[i];
            return center ? screenPoint(center.x, 0.14, center.z) : null;
        },
        screenPoint,
    };
}
