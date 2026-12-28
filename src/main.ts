// The page. It builds the scene, loads the match from src/game, and draws what the match says.
import * as THREE from "three";
import { Session } from "@purrnet/cheetah";
import { Simulation } from "@purrnet/three";
import "./ui/shell.css";
// Written by `npm run dev` and `npm run build`. Run one of them once before `tsc --noEmit` on a fresh checkout.
import { game } from "./game/game.js";
import { BLUE, COUNTING, EMPTY, OVER, PLAYING, RED, Sabet, SUDDEN, WAITING } from "./match/board.js";
import { TILE_HEIGHT } from "./match/layout.js";
import { mountHud } from "./ui/hud.js";
import { mountLobby } from "./ui/lobby.js";
import { createBoard, type BoardView } from "./view/board.js";
import { createStage, fitStage } from "./view/stage.js";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const frame = document.querySelector<HTMLElement>("#frame")!;

const stage = createStage(canvas);

// One match per page. With player-hosted, whoever opens the room runs the match for both; the other joins with the code
// (src/ui/lobby.ts) and its taps are ordered by the host. No account and no project key are needed.
const sim = await Simulation.load(game, { scene: stage.scene, canvas, hosting: "player-hosted" });

const boardOf = () => sim.entities(Sabet)[0];
const sideOf = (player: number): number =>
    player !== 0 && player === Sabet.redSeat ? RED : player !== 0 && player === Sabet.blueSeat ? BLUE : EMPTY;

let boardView: BoardView | null = null;
let hostLeft = false;

/**
 * A guest runs the same simulation as the host and also hears the host's snapshots, so its own countdown can restart
 * under it: the numeral jumps and the count comes back over a round that has already begun. What is drawn is the host's
 * number, clamped so it only ever goes down, and once the round has started the count does not come back until the next
 * one. The simulation itself is left alone.
 */
let countdownShown = 0;
let countStarted = false;
let lastPhase = 0;

function steadyCountdown(phase: number, countdown: number): { phase: number; countdown: number } {
    if (phase === COUNTING) {
        if (countStarted) return { phase: PLAYING, countdown: 0 };
        countdownShown = lastPhase === COUNTING ? Math.min(countdownShown, countdown) : countdown;
    } else if (phase === PLAYING || phase === SUDDEN) {
        countStarted = true;
        countdownShown = 0;
    } else if (phase === WAITING || phase === OVER) {
        countStarted = false;
        countdownShown = 0;
    }
    lastPhase = phase;
    return { phase, countdown: countdownShown };
}

/** The three named levels, as bot styles. Measured in the bot-against-bot runs: the waiter loses badly (1-15 to the
 * steady), the steady trades with the rusher, and the rusher wins more than it loses, so the rusher is the hard one. */
const STYLE_FOR_LEVEL = [2, 0, 1];

/** A solo round against the bot. The level is 0 easy, 1 normal, 2 hard. */
function playBot(level = 1): void {
    const style = STYLE_FOR_LEVEL[level] ?? 0;
    hostLeft = false;
    lobby.notice(null);
    showRelayLine();
    boardOf()?.playBot(style);
}

/** The relay draws its own line when a room ends. Ours says it better, so that line is put away until the next game. */
const relayLineHidden: HTMLElement[] = [];
function hideRelayLine(): void {
    for (const said of document.querySelectorAll<HTMLElement>(".said")) {
        if (!/host left|match ended/i.test(said.textContent ?? "")) continue;
        if (relayLineHidden.includes(said)) continue;
        said.style.display = "none";
        relayLineHidden.push(said);
    }
}
function showRelayLine(): void {
    for (const el of relayLineHidden.splice(0)) el.style.display = "";
}

const hud = mountHud(frame, () => boardOf()?.again(), () => playBot(1));
const lobby = mountLobby(frame, undefined, (style) => playBot(style));

// The host runs the match. When the host leaves, the room is over, and the card says so rather than offering a rematch
// that could never happen.
Session.onDisconnected(({ reason }) => {
    if (reason !== "server-left") return;
    hostLeft = true;
    // Drawn where the page still exists: the board is torn down with the room, the lobby is not.
    lobby.notice("The host left, so this match is over.");
    hideRelayLine();
});

// The tap needs nothing here: Cheetah reads the pointer on this canvas once a tick (src/match/tap.ts), the match turns
// it into a tile, and the board decides who claimed it.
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

        const board = boardOf();
        if (board) {
            if (!boardView) {
                boardView = createBoard(board.centers);
                stage.scene.add(boardView.group);
            }
            boardView.show(board, time);
            const steady = steadyCountdown(board.phase, board.countdown);
            hud({
                phase: steady.phase,
                red: board.red,
                blue: board.blue,
                remaining: board.remaining,
                winner: board.winner,
                side: sideOf(sim.status.player),
                bot: Sabet.botSide,
                countdown: steady.countdown,
                hostLeft,
            });
        } else {
            hud.blank();
            if (hostLeft) hideRelayLine();
        }
        // A room that ended is not a room with two players in it: the lobby has to come back even if the seat count lags.
        lobby(hostLeft ? 0 : Session.players.length, hostLeft ? 0 : Sabet.botSide);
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
    const onScreen = (i: number): { x: number; y: number } | null => {
        const center = boardOf()?.centers[i];
        if (!center) return null;
        return screenPoint(center.x, TILE_HEIGHT, center.z);
    };
    (window as unknown as Record<string, unknown>).sabet = {
        state: () => {
            const board = boardOf();
            if (!board) return null;
            return {
                phase: board.phase,
                lit: board.lit,
                tiles: Array.from(board.tiles),
                red: board.red,
                blue: board.blue,
                remaining: board.remaining,
                claims: board.claims,
                winner: board.winner,
                window: board.litWindow(),
            };
        },
        players: () => Session.players.length,
        room: () => Session.room,
        side: () => sideOf(sim.status.player),
        onScreen,
        screenPoint,
        center: (i: number) => boardOf()?.centers[i] ?? null,
        bots: (a: number, b: number) => boardOf()?.playBots(a, b),
        record: () => {
            const board = boardOf();
            if (!board) return null;
            return {
                red: board.red,
                blue: board.blue,
                winner: board.winner,
                phase: board.phase,
                countdown: board.countdown,
                log: Array.from(board.logTile).map((tile, i) => ({
                    tile,
                    side: board.logSide[i],
                    at: board.logAt[i],
                    wait: board.logWait[i],
                })),
            };
        },
    };
}
