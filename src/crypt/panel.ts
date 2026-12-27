// The master's controls and everyone's scoreboard: the room, the bar, the hand, and each monster's tiles.
import { type Crypt } from "./room.js";

const STYLE = `
#panel { position: absolute; inset: 0; pointer-events: none; font: 14px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e8edf2; }
#panel .top { position: absolute; top: 0; left: 0; right: 0; display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; padding: 12px 14px; }
#panel .room { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; opacity: .65; }
#panel .bar { text-align: center; }
#panel .bar b { font-size: 20px; font-variant-numeric: tabular-nums; }
#panel .bar span { display: block; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; opacity: .55; }
#panel .seat { text-align: right; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; opacity: .75; }
#panel .monsters { position: absolute; left: 0; right: 0; bottom: 62px; display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; padding: 0 12px; }
#panel .monster { display: flex; align-items: baseline; gap: 6px; padding: 4px 9px; border-radius: 999px; background: #182029; font-size: 12px; }
#panel .monster b { font-size: 15px; font-variant-numeric: tabular-nums; }
#panel .monster.carried { opacity: .55; }
#panel .hand { position: absolute; left: 0; right: 0; bottom: 10px; display: flex; justify-content: center; gap: 8px; padding: 0 12px; }
#panel .hand button { pointer-events: auto; font: inherit; font-size: 13px; font-weight: 600; padding: 10px 14px; border: 0; border-radius: 10px; background: #232b36; color: #e8edf2; cursor: pointer; }
#panel .hand button b { color: #ffd166; margin-left: 5px; }
#panel .hand button:disabled { opacity: .4; cursor: default; }
#panel .hand button.armed { background: #ffd166; color: #101418; }
#panel .hand button.armed b { color: #101418; }
#panel .card { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 6px; background: rgba(9, 12, 16, .62); }
#panel .card.on { display: flex; }
#panel .card .what { font-size: 26px; font-weight: 700; letter-spacing: -0.4px; text-align: center; padding: 0 16px; }
#panel .card .line { font-size: 15px; opacity: .8; text-align: center; padding: 0 20px; }
#panel .card button { pointer-events: auto; margin-top: 10px; font: inherit; font-weight: 600; padding: 11px 20px; border: 0; border-radius: 10px; background: #ffd166; color: #101418; cursor: pointer; }
`;

export interface PanelState {
    room: number;
    bar: number;
    total: number;
    remaining: number;
    phase: number;
    outcome: number;
    /** This machine's role: "master", "monster" or "". */
    role: string;
    /** The master's hand. */
    snuff: number;
    lure: number;
    lock: number;
    lockArmed: boolean;
    /** Every monster: seat, score, carried, and the colour its tiles are. */
    monsters: { seat: number; score: number; carried: number; colour: string }[];
    /** The lit tile is out: a snuff is running. */
    snuffed: boolean;
    lured: boolean;
}

export interface Panel {
    update(state: PanelState): void;
}

/** The scoreboard, and the master's three tricks. */
export function mountPanel(
    frame: HTMLElement,
    onSnuff: () => void,
    onLure: (seat: number) => void,
    onLock: () => void,
    onNewRun: () => void,
): Panel {
    const style = document.createElement("style");
    style.textContent = STYLE;
    const box = document.createElement("div");
    box.id = "panel";
    box.innerHTML = `
        <div class="top">
            <div class="room" data-room>Room 1</div>
            <div class="bar"><b data-bar>6</b><span data-barlabel>to hold</span></div>
            <div class="seat" data-seat></div>
        </div>
        <div class="monsters" data-monsters></div>
        <div class="hand" data-hand>
            <button type="button" data-snuff>Snuff<b>2</b></button>
            <button type="button" data-lure>Lure<b>2</b></button>
            <button type="button" data-lock>Lock<b>2</b></button>
        </div>
        <div class="card" data-card>
            <div class="what" data-what></div>
            <div class="line" data-line></div>
            <button type="button" data-newrun>New run</button>
        </div>`;
    frame.append(style, box);

    const roomLabel = box.querySelector<HTMLElement>("[data-room]")!;
    const barLabel = box.querySelector<HTMLElement>("[data-bar]")!;
    const barNote = box.querySelector<HTMLElement>("[data-barlabel]")!;
    const seatLabel = box.querySelector<HTMLElement>("[data-seat]")!;
    const monsterRow = box.querySelector<HTMLElement>("[data-monsters]")!;
    const hand = box.querySelector<HTMLElement>("[data-hand]")!;
    const snuffButton = box.querySelector<HTMLButtonElement>("[data-snuff]")!;
    const lureButton = box.querySelector<HTMLButtonElement>("[data-lure]")!;
    const lockButton = box.querySelector<HTMLButtonElement>("[data-lock]")!;
    const card = box.querySelector<HTMLElement>("[data-card]")!;
    const what = box.querySelector<HTMLElement>("[data-what]")!;
    const line = box.querySelector<HTMLElement>("[data-line]")!;
    const newRun = box.querySelector<HTMLButtonElement>("[data-newrun]")!;

    let lureChoosing = false;
    let lastMonsters = "";
    let lastKey = "";

    snuffButton.addEventListener("click", () => {
        snuffButton.blur();
        lureChoosing = false;
        onSnuff();
    });
    lureButton.addEventListener("click", () => {
        lureButton.blur();
        lureChoosing = !lureChoosing;
        lastKey = "";
    });
    lockButton.addEventListener("click", () => {
        lockButton.blur();
        lureChoosing = false;
        onLock();
    });
    newRun.addEventListener("click", () => {
        newRun.blur();
        onNewRun();
    });

    return {
        update(state: PanelState): void {
            const key = [
                state.room, state.bar, state.total, Math.ceil(state.remaining), state.phase, state.outcome,
                state.role, state.snuff, state.lure, state.lock, state.lockArmed, state.snuffed, lureChoosing,
                state.monsters.map((m) => `${m.seat}:${m.score}:${m.carried}`).join(","),
            ].join("|");
            if (key === lastKey) return;
            lastKey = key;

            roomLabel.textContent = `Room ${state.room}`;
            barLabel.textContent = String(state.bar);
            seatLabel.textContent =
                state.role === "master" ? "you run the room" : state.role === "monster" ? "you are a monster" : "";
            seatLabel.style.opacity = state.role === "" ? "0" : "0.75";

            const master = state.role === "master";
            barNote.textContent = master ? "keep them under" : "tiles take the room";
            hand.style.display = master ? "flex" : "none";
            snuffButton.querySelector("b")!.textContent = String(state.snuff);
            lureButton.querySelector("b")!.textContent = String(state.lure);
            lockButton.querySelector("b")!.textContent = String(state.lock);
            snuffButton.disabled = state.snuff <= 0 || state.phase !== 1;
            lureButton.disabled = state.lure <= 0 || state.phase !== 1;
            lockButton.disabled = state.lock <= 0 || state.phase !== 1;
            lockButton.classList.toggle("armed", state.lockArmed);

            // The monsters' scores, live, and a lure picks one of them by its chip.
            const chips = state.monsters
                .map(
                    (m) =>
                        `<span class="monster${lureChoosing ? " pick" : ""}" data-seat="${m.seat}" style="pointer-events:${lureChoosing ? "auto" : "none"};cursor:${lureChoosing ? "pointer" : "default"}">` +
                        `<span style="width:9px;height:9px;border-radius:50%;background:${m.colour};display:inline-block"></span>` +
                        `<span>monster ${m.seat}</span><b>${m.score}</b>` +
                        (m.carried > 0 ? `<span class="carried">+${m.carried} carried</span>` : "") +
                        `</span>`,
                )
                .join("");
            if (chips !== lastMonsters) {
                monsterRow.innerHTML = chips;
                lastMonsters = chips;
                for (const chip of Array.from(monsterRow.querySelectorAll<HTMLElement>(".monster"))) {
                    chip.addEventListener("click", () => {
                        const seat = Number(chip.dataset.seat);
                        lureChoosing = false;
                        lastKey = "";
                        onLure(seat);
                    });
                }
            }

            const over = state.phase === 2 || state.phase === 3;
            card.classList.toggle("on", over);
            if (state.phase === 3) {
                what.textContent = master ? "You held the room" : "The room held";
                line.textContent = `The monsters took ${state.total} of ${state.bar} and lost what they carried.`;
                newRun.style.display = master ? "block" : "none";
            } else if (state.phase === 2) {
                what.textContent = master ? "The monsters took the room" : "You took the room";
                line.textContent = `${state.total} of ${state.bar}. Deeper, and the bar rises.`;
                newRun.style.display = "none";
            } else {
                newRun.style.display = "none";
            }
            if (state.phase === 1 && state.snuffed) line.textContent = "The light is out";
        },
    };
}
