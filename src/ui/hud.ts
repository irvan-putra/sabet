// The score, the clock and the end of a round. Plain DOM over the square frame; it draws the match's numbers, nothing
// of its own.
import { BLUE, EMPTY, RED } from "../match/board.js";

const STYLE = `
#hud { position: absolute; inset: 0; pointer-events: none; font: 14px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e8edf2; }
#hud .top { position: absolute; top: 0; left: 0; right: 0; transition: opacity .2s; display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; padding: 14px 16px; }
#hud .side { display: flex; align-items: baseline; gap: 7px; }
#hud .side.right { justify-content: flex-end; }
#hud .dot { width: 9px; height: 9px; border-radius: 50%; flex: 0 0 auto; transform: translateY(-1px); }
#hud .score { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.5px; }
#hud .you { font-size: 11px; letter-spacing: .09em; text-transform: uppercase; opacity: .55; }
#hud .clock { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; opacity: .85; min-width: 2.4em; text-align: center; }
#hud .clock.low { color: #ffd166; opacity: 1; }
#hud .hint { position: absolute; left: 0; right: 0; top: 62px; text-align: center; font-size: 13px; letter-spacing: .04em; opacity: .6; transition: opacity .3s; }
#hud .card { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 6px; background: rgba(9, 12, 16, .58); }
#hud .card.on { display: flex; }
#hud .card .what { font-size: 30px; font-weight: 700; letter-spacing: -0.5px; }
#hud .card .line { font-size: 16px; opacity: .8; font-variant-numeric: tabular-nums; }
#hud .card button { pointer-events: auto; margin-top: 12px; font: inherit; font-weight: 600; padding: 12px 22px; border: 0; border-radius: 10px; background: #ffd166; color: #101418; cursor: pointer; }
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
}

/** Puts the score bar and the end-of-round card on the frame. `onAgain` is called by the card's button. */
export function mountHud(frame: HTMLElement, onAgain: () => void): (state: HudState) => void {
    const style = document.createElement("style");
    style.textContent = STYLE;
    const hud = document.createElement("div");
    hud.id = "hud";
    hud.innerHTML = `
        <div class="top">
            <div class="side left"><span class="dot" style="background:#e0524a"></span><span class="score" data-red>0</span><span class="you" data-red-you></span></div>
            <div class="clock" data-clock>60</div>
            <div class="side right"><span class="you" data-blue-you></span><span class="score" data-blue>0</span><span class="dot" style="background:#4a8ce0"></span></div>
        </div>
        <div class="hint" data-hint></div>
        <div class="card" data-card>
            <div class="what" data-what></div>
            <div class="line" data-line></div>
            <button type="button" data-again>Play again</button>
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
    const again = hud.querySelector<HTMLButtonElement>("[data-again]")!;
    again.addEventListener("click", () => {
        again.blur();
        onAgain();
    });

    let shownPhase = -1;
    let shownRed = -1;
    let shownBlue = -1;
    let shownClock = -1;
    let shownSide = -1;

    return (state: HudState): void => {
        if (state.red !== shownRed) {
            redScore.textContent = String(state.red);
            shownRed = state.red;
        }
        if (state.blue !== shownBlue) {
            blueScore.textContent = String(state.blue);
            shownBlue = state.blue;
        }
        if (state.side !== shownSide) {
            redYou.textContent = state.side === RED ? "you" : "";
            blueYou.textContent = state.side === BLUE ? "you" : "";
            shownSide = state.side;
        }
        const seconds = Math.max(0, Math.ceil(state.remaining));
        if (seconds !== shownClock) {
            clock.textContent = String(seconds);
            clock.classList.toggle("low", seconds <= 10);
            shownClock = seconds;
        }
        if (state.phase !== shownPhase) {
            shownPhase = state.phase;
            // Nothing is being played until a second player sits down, and the lobby covers the board then.
            hud.querySelector<HTMLElement>(".top")!.style.opacity = state.phase === 0 ? "0" : "1";
            const over = state.phase === 2;
            card.classList.toggle("on", over);
            if (over) {
                if (state.winner === EMPTY) what.textContent = "A draw";
                else if (state.side === EMPTY) what.textContent = state.winner === RED ? "Red won" : "Blue won";
                else what.textContent = state.winner === state.side ? "You won" : "You lost";
                line.textContent = `${state.red} – ${state.blue}`;
            }
        }
        hint.textContent =
            state.phase === 3
                ? "Sudden death: the next tile decides"
                : state.phase === 1
                  ? "Tap the lit tile"
                  : "";
    };
}
