// The way two people get into one room: one opens it and reads out a code, the other types it in. It also takes the
// invite link, which joins while the page loads.
import { Session } from "@purrnet/cheetah";

const STYLE = `
#lobby { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 24px; text-align: center; background: rgba(9, 12, 16, .93); font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #e8edf2; }
#lobby.on { display: flex; }
#lobby [hidden] { display: none !important; }
#lobby h1 { margin: 0; font-size: 30px; letter-spacing: -0.6px; font-weight: 700; }
#lobby p { margin: 0; max-width: 22em; opacity: .7; }
#lobby .row { display: flex; gap: 8px; width: min(100%, 300px); }
#lobby button { font: inherit; font-weight: 600; padding: 11px 16px; border: 0; border-radius: 10px; background: #ffd166; color: #101418; cursor: pointer; flex: 1 1 auto; }
#lobby button.ghost { background: #232b36; color: #e8edf2; }
#lobby button:disabled { opacity: .55; cursor: default; }
#lobby button:active:not(:disabled) { transform: scale(.98); }
#lobby input { font: inherit; font-weight: 600; letter-spacing: .22em; text-transform: uppercase; text-align: center; padding: 11px 12px; width: 100%; min-width: 0; border: 1px solid #2d3743; border-radius: 10px; background: #131920; color: #e8edf2; }
#lobby .code { font-size: 34px; font-weight: 700; letter-spacing: .3em; padding: 6px 0 6px .3em; color: #ffd166; }
#lobby .said { min-height: 1.4em; font-size: 13px; opacity: .75; }
#lobby .or { font-size: 11px; letter-spacing: .12em; text-transform: uppercase; opacity: .45; }
`;

type Mode = "alone" | "opening" | "hosting" | "joining" | "joined";

/** Shows the room panel until two players are in the match. `update` is called each frame with how many are in. */
export function mountLobby(frame: HTMLElement): (players: number) => void {
    const style = document.createElement("style");
    style.textContent = STYLE;
    const box = document.createElement("div");
    box.id = "lobby";
    box.innerHTML = `
        <h1>sabet</h1>
        <p>Two players, one tap. Sixty seconds, and the most tiles wins.</p>
        <div class="row" data-open-row><button type="button" data-open>Open a room</button></div>
        <div class="or">or</div>
        <div class="row"><input data-code placeholder="ROOM CODE" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" /><button type="button" class="ghost" data-join>Join</button></div>
        <div class="code" data-room hidden></div>
        <div class="row" data-link-row hidden><button type="button" class="ghost" data-link>Copy invite link</button></div>
        <div class="said" data-said></div>`;
    frame.append(style, box);

    const openRow = box.querySelector<HTMLElement>("[data-open-row]")!;
    const openButton = box.querySelector<HTMLButtonElement>("[data-open]")!;
    const codeInput = box.querySelector<HTMLInputElement>("[data-code]")!;
    const joinButton = box.querySelector<HTMLButtonElement>("[data-join]")!;
    const roomLabel = box.querySelector<HTMLElement>("[data-room]")!;
    const linkRow = box.querySelector<HTMLElement>("[data-link-row]")!;
    const linkButton = box.querySelector<HTMLButtonElement>("[data-link]")!;
    const said = box.querySelector<HTMLElement>("[data-said]")!;

    let mode: Mode = "alone";
    let room = "";
    let shown = false;

    const link = (): string =>
        `${location.origin}${location.pathname.replace(/index\.html$/, "")}?join=${encodeURIComponent(room)}`;

    function render(): void {
        const alone = mode === "alone";
        openRow.hidden = !alone;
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

    return (players: number): void => {
        const wanted = players < 2;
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
}
