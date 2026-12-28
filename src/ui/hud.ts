// The score, the clock, the race between them and the end of a round. Plain DOM over the square frame; it draws the
// match's numbers, nothing of its own. The bar under the scores is there so someone watching can tell who is ahead
// without being told.
import { BLUE, EMPTY, RED } from "../match/board.js";
import { CREAM, DIM, FUR, INK, LINE, MUZZLE, PLATE, SIDE_NAMES, WARM, faceSvg } from "../view/munyuk.js";

const STYLE = `
#hud { position: absolute; inset: 0; pointer-events: none; font: 14px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: ${INK}; }
#hud .top { position: absolute; top: 0; left: 0; right: 0; transition: opacity .2s; display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; padding: 14px 16px; }
#hud .side { display: flex; align-items: center; gap: 8px; }
#hud .side.right { justify-content: flex-end; }
#hud .dot { width: 20px; height: 20px; border-radius: 50%; flex: 0 0 auto; border: 2px solid ${LINE}; }
#hud .score { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.5px; color: ${INK}; }
#hud .you { font-size: 11px; letter-spacing: .09em; text-transform: uppercase; color: ${DIM}; }
#hud .clock { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; min-width: 2.4em; text-align: center; color: ${INK}; background: ${PLATE}; border: 2px solid ${LINE}; border-radius: 14px; padding: 2px 10px; }
#hud .clock.low { color: ${MUZZLE}; border-color: ${WARM}; }
#hud .clock.urgent { color: #ff5d52; border-color: #ff5d52; animation: hud-beat .5s steps(2, end) infinite; }
@keyframes hud-beat { 50% { transform: scale(1.16); } }
/* The race: how the claimed tiles are split, red from the left and blue from the right, with the middle marked. */
#hud .race { position: absolute; top: 62px; left: 18px; right: 18px; height: 10px; border-radius: 6px; background: ${PLATE}; border: 2px solid ${LINE}; overflow: hidden; transition: opacity .2s; }
#hud .race i { position: absolute; top: 0; bottom: 0; transition: width .18s linear; }
#hud .race .red { left: 0; background: ${FUR}; }
#hud .race .blue { right: 0; background: ${CREAM}; }
#hud .race .mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; background: ${LINE}; }
#hud .count { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; font-size: 84px; font-weight: 700; color: ${MUZZLE}; letter-spacing: -2px; }
#hud .count.on { display: flex; }
/* The hint sits under the board rather than over its top edge: the board's own margin there is empty in both
   orientations, because the frame is square, and the score row already owns the space above it. */
#hud .hint { position: absolute; left: 0; right: 0; bottom: 12px; text-align: center; font-size: 13px; letter-spacing: .04em; color: ${DIM}; transition: opacity .3s; }
#hud .card { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 8px; background: rgba(20, 16, 13, .88); }
#hud .card.on { display: flex; }
#hud .card .face { animation: hud-bob 2.4s ease-in-out infinite; }
@keyframes hud-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
#hud .card .what { font-size: 30px; font-weight: 700; letter-spacing: -0.5px; color: ${INK}; }
#hud .card .line { font-size: 16px; color: ${DIM}; font-variant-numeric: tabular-nums; }
#hud .card button { pointer-events: auto; margin-top: 12px; font: inherit; font-weight: 700; padding: 12px 24px; border: 0; border-radius: 16px; background: ${WARM}; color: #1c1612; cursor: pointer; }
#hud .card button.ghost { background: ${PLATE}; color: ${INK}; border: 2px solid ${LINE}; }
#hud .card button:active { transform: scale(.97); }
`;

export interface HudState {
    phase: number;
    red: number;
    blue: number;
    remaining: number;
    winner: number;
    /** This machine's side: RED, BLUE, or EMPTY before a seat is taken. */
    side: number;
    /** The side a bot plays, or EMPTY. */
    bot: number;
    /** Seconds left of the countdown before a round, 0 when none is running. */
    countdown: number;
    /** The host left the room: the match is over, and there is nothing here to play again. */
    hostLeft: boolean;
}

/** Puts the score bar, the race and the end-of-round card on the frame. */
export type HudUpdate = ((state: HudState) => void) & {
    /** Clears the bar and the hint when there is no board left to describe. */
    blank: () => void;
};

export function mountHud(frame: HTMLElement, onAgain: () => void, onPlayBot: () => void): HudUpdate {
    const style = document.createElement("style");
    style.textContent = STYLE;
    const hud = document.createElement("div");
    hud.id = "hud";
    hud.innerHTML = `
        <div class="top">
            <div class="side left"><span class="dot" style="background:${FUR}"></span><span class="score" data-red>0</span><span class="you" data-red-you></span></div>
            <div class="clock" data-clock>30</div>
            <div class="side right"><span class="you" data-blue-you></span><span class="score" data-blue>0</span><span class="dot" style="background:${CREAM}"></span></div>
        </div>
        <div class="race" data-race><i class="red" data-race-red style="width:50%"></i><i class="blue" data-race-blue style="width:50%"></i><i class="mid"></i></div>
        <div class="count" data-count></div>
        <div class="hint" data-hint></div>
        <div class="card" data-card>
            <div class="face" data-face></div>
            <div class="what" data-what></div>
            <div class="line" data-line></div>
            <button type="button" data-again>Play again</button>
            <button type="button" class="ghost" data-bot>Play the bot</button>
        </div>`;
    frame.append(style, hud);

    const redScore = hud.querySelector<HTMLElement>("[data-red]")!;
    const blueScore = hud.querySelector<HTMLElement>("[data-blue]")!;
    const clock = hud.querySelector<HTMLElement>("[data-clock]")!;
    const hint = hud.querySelector<HTMLElement>("[data-hint]")!;
    const card = hud.querySelector<HTMLElement>("[data-card]")!;
    const what = hud.querySelector<HTMLElement>("[data-what]")!;
    const line = hud.querySelector<HTMLElement>("[data-line]")!;
    const redYou = hud.querySelector<HTMLElement>("[data-red-you]")!;
    const blueYou = hud.querySelector<HTMLElement>("[data-blue-you]")!;
    const face = hud.querySelector<HTMLElement>("[data-face]")!;
    const again = hud.querySelector<HTMLButtonElement>("[data-again]")!;
    const botButton = hud.querySelector<HTMLButtonElement>("[data-bot]")!;
    const race = hud.querySelector<HTMLElement>("[data-race]")!;
    const raceRed = hud.querySelector<HTMLElement>("[data-race-red]")!;
    const raceBlue = hud.querySelector<HTMLElement>("[data-race-blue]")!;
    const count = hud.querySelector<HTMLElement>("[data-count]")!;
    again.addEventListener("click", () => {
        again.blur();
        onAgain();
    });
    botButton.addEventListener("click", () => {
        botButton.blur();
        onPlayBot();
    });

    let shownPhase = -1;
    let shownRed = -1;
    let shownBlue = -1;
    let shownClock = -1;
    let shownSide = -1;
    let shownCount = -1;
    let shownHostLeft = false;

    const update = (state: HudState): void => {
        if (state.red !== shownRed) {
            redScore.textContent = String(state.red);
            shownRed = state.red;
        }
        if (state.blue !== shownBlue) {
            blueScore.textContent = String(state.blue);
            shownBlue = state.blue;
        }
        // The bar: red's share of the tiles anyone holds, so a spectator sees who is ahead without reading numbers.
        const held = state.red + state.blue;
        const share = held === 0 ? 0.5 : state.red / held;
        raceRed.style.width = `${(share * 100).toFixed(1)}%`;
        raceBlue.style.width = `${((1 - share) * 100).toFixed(1)}%`;
        if (state.side !== shownSide) {
            redYou.textContent = state.side === RED ? "you" : state.bot === RED ? "bot" : "";
            blueYou.textContent = state.side === BLUE ? "you" : state.bot === BLUE ? "bot" : "";
            shownSide = state.side;
        }
        const ticks = state.countdown > 0 ? Math.ceil(state.countdown) : 0;
        if (ticks !== shownCount) {
            count.textContent = ticks > 0 ? String(ticks) : "";
            count.classList.toggle("on", ticks > 0);
            shownCount = ticks;
        }
        const seconds = Math.max(0, Math.ceil(state.remaining));
        if (seconds !== shownClock) {
            clock.textContent = String(seconds);
            clock.classList.toggle("low", seconds <= 10 && seconds > 5);
            clock.classList.toggle("urgent", seconds <= 5);
            shownClock = seconds;
        }
        if (state.phase !== shownPhase || state.hostLeft !== shownHostLeft) {
            shownPhase = state.phase;
            shownHostLeft = state.hostLeft;
            // Nothing is being played until a second player sits down, and the lobby covers the board then.
            const hidden = state.phase === 0;
            hud.querySelector<HTMLElement>(".top")!.style.opacity = hidden ? "0" : "1";
            race.style.opacity = hidden ? "0" : "1";
            const over = state.phase === 2;
            card.classList.toggle("on", over || state.hostLeft);
            if (state.hostLeft) {
                what.textContent = "The host left";
                line.textContent = "This room is over. Play the bot, or open a new room.";
                face.innerHTML = faceSvg(72, "calm");
                again.style.display = "none";
                botButton.style.display = "block";
            } else if (over) {
                again.style.display = "block";
                botButton.style.display = "none";
                const winner = SIDE_NAMES[state.winner] ?? "";
                const mine = state.side !== EMPTY && state.winner === state.side;
                if (state.winner === EMPTY) what.textContent = "A draw";
                else if (state.side === EMPTY) what.textContent = `${winner} won`;
                else what.textContent = mine ? "You won" : state.bot === EMPTY ? "You lost" : "The bot won";
                face.innerHTML = faceSvg(72, state.winner === EMPTY ? "calm" : mine ? "happy" : "sad");
                line.textContent = `${state.red} – ${state.blue}`;
            }
        }
        hint.textContent =
            state.phase === 4
                ? "Get ready"
                : state.phase === 3
                ? "Sudden death: next tile decides, or a draw at 0"
                : state.phase === 1
                  ? "Tap the lit tile"
                  : "";
    };
    update.blank = (): void => {
        hint.textContent = "";
        card.classList.remove("on");
        hud.querySelector<HTMLElement>(".top")!.style.opacity = "0";
        race.style.opacity = "0";
        count.classList.remove("on");
        count.textContent = "";
    };
    return update;
}
