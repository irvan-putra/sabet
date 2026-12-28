// The way two people get into one room: one opens it and reads out a code, the other types it in. It also takes the
// invite link, which joins while the page loads.
import { Session } from "@purrnet/cheetah";
import { DIM, INK, LINE, MUZZLE, PLATE, WARM, faceSvg } from "../view/munyuk.js";

const STYLE = `
#lobby { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: safe center; gap: 10px; padding: 14px 18px; text-align: center; overflow-y: auto; overscroll-behavior: contain; background: rgba(20, 16, 13, .94); font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: ${INK}; }
#lobby.on { display: flex; }
#lobby [hidden] { display: none !important; }
#lobby .pet { animation: lobby-bob 2.6s ease-in-out infinite; }
@keyframes lobby-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }
#lobby h1 { margin: 0; font-size: 30px; letter-spacing: -0.6px; font-weight: 700; color: ${INK}; }
#lobby p { margin: 0; max-width: 22em; color: ${DIM}; }
#lobby .row { display: flex; gap: 8px; width: min(100%, 300px); }
#lobby button { font: inherit; font-weight: 700; padding: 12px 16px; border: 0; border-radius: 16px; background: ${WARM}; color: #1c1612; cursor: pointer; flex: 1 1 auto; }
#lobby button.ghost { background: ${PLATE}; color: ${INK}; border: 2px solid ${LINE}; }
#lobby button:disabled { opacity: .55; cursor: default; }
#lobby button:active:not(:disabled) { transform: scale(.98); }
#lobby input { font: inherit; font-weight: 700; letter-spacing: .22em; text-transform: uppercase; text-align: center; padding: 12px; width: 100%; min-width: 0; border: 2px solid ${LINE}; border-radius: 14px; background: ${PLATE}; color: ${INK}; }
#lobby input::placeholder { color: ${DIM}; letter-spacing: .18em; }
#lobby input:focus { outline: none; border-color: ${WARM}; }
#lobby .code { font-size: 34px; font-weight: 700; letter-spacing: .3em; padding: 4px 0 4px .3em; color: ${MUZZLE}; }
#lobby .said { min-height: 1.4em; font-size: 13px; color: ${DIM}; }
#lobby .or { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; color: ${DIM}; opacity: .7; }
#lobby .levels { display: flex; gap: 8px; width: min(100%, 300px); }
#lobby .levels button { padding: 10px 8px; font-size: 13px; }
#lobby .pet svg { width: 64px; height: 64px; }
/* The frame is a square of the shorter side, so a phone in landscape gives the room screen very little height. Everything
   shrinks to fit before anything scrolls. */
@container (max-height: 430px) {
  #lobby { gap: 5px; padding: 8px 14px; }
  #lobby .pet svg { width: 38px; height: 38px; }
  #lobby h1 { font-size: 20px; }
  #lobby p { font-size: 11px; line-height: 1.3; }
  #lobby .code { font-size: 24px; }
  #lobby button, #lobby input { padding: 8px 10px; }
  #lobby .said { font-size: 12px; }
}
@container (max-height: 560px) {
  #lobby { gap: 6px; padding: 10px 16px; }
  #lobby .pet svg { width: 44px; height: 44px; }
  #lobby h1 { font-size: 22px; }
  #lobby p { font-size: 12px; }
#lobby .notice { width: 100%; padding: 9px 12px; border-radius: 12px; background: ${WARM}; color: #1c1612; font-weight: 700; font-size: 13px; line-height: 1.3; }
  #lobby .code { font-size: 26px; }
  #lobby button, #lobby input { padding: 9px 12px; }
}
`;

type Mode = "alone" | "opening" | "hosting" | "joining" | "joined";

/** Shows the room panel until two players are in the match. `update` is called each frame with how many are in. */
/** What the lobby says the game is. The tap race's line is the default; a page with a different game passes its own. */
export const TAP_RACE_LINE =
    "Two players, one tap. Thirty seconds, and the most tiles wins. A tile is one of these faces: it opens its eyes when it lights.";

export type LobbyUpdate = ((players: number, bot: number) => void) & {
    /** A message that outlives the board, such as a room that ended because the host left. */
    notice: (text: string | null) => void;
};

export function mountLobby(
    frame: HTMLElement,
    line: string = TAP_RACE_LINE,
    onPlayBot: (style: number) => void = () => {},
): LobbyUpdate {
    const style = document.createElement("style");
    style.textContent = STYLE;
    const box = document.createElement("div");
    box.id = "lobby";
    box.innerHTML = `
        <div class="pet">${faceSvg(88, "calm")}</div>
        <h1>sabet</h1>
        <p>${line}</p>
        <div class="notice" data-notice hidden></div>
        <div class="row" data-open-row><button type="button" data-open>Open a room</button></div>
        <div class="or">or</div>
        <div class="row"><input data-code placeholder="ROOM CODE" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" /><button type="button" class="ghost" data-join>Join</button></div>
        <div class="code" data-room hidden></div>
        <div class="row" data-link-row hidden><button type="button" class="ghost" data-link>Copy invite link</button></div>
        <div class="or" data-solo-or>or play the bot</div>
        <div class="levels" data-levels>
            <button type="button" data-level="0">Easy</button>
            <button type="button" data-level="1">Normal</button>
            <button type="button" data-level="2">Hard</button>
        </div>
        <div class="said" data-said></div>`;
    frame.append(style, box);

    const notice = box.querySelector<HTMLElement>("[data-notice]")!;
    const openRow = box.querySelector<HTMLElement>("[data-open-row]")!;
    const openButton = box.querySelector<HTMLButtonElement>("[data-open]")!;
    const codeInput = box.querySelector<HTMLInputElement>("[data-code]")!;
    const joinButton = box.querySelector<HTMLButtonElement>("[data-join]")!;
    const roomLabel = box.querySelector<HTMLElement>("[data-room]")!;
    const linkRow = box.querySelector<HTMLElement>("[data-link-row]")!;
    const linkButton = box.querySelector<HTMLButtonElement>("[data-link]")!;
    const said = box.querySelector<HTMLElement>("[data-said]")!;
    const soloOr = box.querySelector<HTMLElement>("[data-solo-or]")!;
    const levels = box.querySelector<HTMLElement>("[data-levels]")!;
    for (const button of Array.from(box.querySelectorAll<HTMLButtonElement>("[data-level]"))) {
        button.addEventListener("click", () => {
            button.blur();
            onPlayBot(Number(button.dataset.level));
        });
    }

    let mode: Mode = "alone";
    let room = "";
    let shown = false;

    const link = (): string =>
        `${location.origin}${location.pathname.replace(/index\.html$/, "")}?join=${encodeURIComponent(room)}`;

    function render(): void {
        const alone = mode === "alone";
        openRow.hidden = !alone;
        soloOr.hidden = !alone;
        levels.hidden = !alone;
        codeInput.parentElement!.hidden = !alone;
        box.querySelector<HTMLElement>(".or")!.hidden = !alone;
        openButton.disabled = mode === "opening";
        joinButton.disabled = mode === "joining" || codeInput.value.trim().length < 4;
        roomLabel.hidden = room === "";
        roomLabel.textContent = room;
        linkRow.hidden = room === "";
        if (mode === "opening") said.textContent = "Opening a room…";
        if (mode === "joining") said.textContent = "Joining…";
        if (mode === "hosting") said.textContent = "Waiting for the other player. They type the code, or open the link.";
        if (mode === "joined") said.textContent = "In the room. Waiting for the other player…";
    }

    async function open(): Promise<void> {
        mode = "opening";
        said.textContent = "";
        render();
        const result = await Session.open();
        if (!result.ok) {
            mode = "alone";
            said.textContent = result.message || "The room could not be opened.";
            render();
            return;
        }
        room = result.room;
        mode = "hosting";
        render();
    }

    async function join(): Promise<void> {
        const code = codeInput.value.trim().toUpperCase();
        if (code.length < 4) return;
        mode = "joining";
        said.textContent = "";
        render();
        const result = await Session.join(code);
        if (!result.ok) {
            mode = "alone";
            said.textContent = result.message || "That room could not be joined.";
            render();
            return;
        }
        room = result.room || code;
        mode = "joined";
        render();
    }

    openButton.addEventListener("click", () => {
        openButton.blur();
        void open();
    });
    joinButton.addEventListener("click", () => {
        joinButton.blur();
        void join();
    });
    codeInput.addEventListener("input", () => {
        codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
        render();
    });
    codeInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") void join();
    });
    linkButton.addEventListener("click", async () => {
        linkButton.blur();
        try {
            await navigator.clipboard.writeText(link());
            said.textContent = "Link copied. Send it to the other player.";
        } catch {
            said.textContent = link();
        }
    });

    // A page opened from an invite link joins while it loads, so there is nothing to press.
    if (new URLSearchParams(location.search).has("join")) {
        mode = "joining";
        room = (new URLSearchParams(location.search).get("join") || "").toUpperCase();
        render();
    }

    Session.onDisconnected(({ message }) => {
        mode = "alone";
        room = "";
        said.textContent = message || "You left the room.";
        render();
    });

    render();

    const update = (players: number, bot: number): void => {
        const wanted = players < 2 && bot === 0;
        if (wanted !== shown) {
            shown = wanted;
            box.classList.toggle("on", wanted);
        }
        if (mode === "joining" && Session.room !== "") {
            room = Session.room;
            mode = "joined";
            render();
        }
    };
    // The board is gone by the time a room ends, so this is the only place left that can tell a player why.
    update.notice = (text: string | null): void => {
        notice.hidden = !text;
        notice.textContent = text ?? "";
    };
    return update;
}
