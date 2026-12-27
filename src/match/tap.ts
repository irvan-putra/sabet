// A tap, as a player's input: one press, and where on the board it landed. Cheetah samples this once a tick on the
// player's own machine, sends it, and the host puts both players' taps in tick order, so the first tap in match time
// claims the tile however far each machine is from the host.
import { Input, MatchEvent, noPlayer, Vec3, type Devices, type PlayerID } from "@purrnet/cheetah";
import { TILE_HEIGHT } from "./layout.js";

export class Tap extends Input {
    /** True on the tick the pointer went down. A held finger is one tap, not one a tick. */
    press = false;
    /** Where on the tiles' top face the press landed. */
    at = Vec3.zero;

    sample(devices: Devices): void {
        const down = devices.pointer.press.down || devices.mouse.left.down;
        const ground = devices.camera.pointerRay().pointAtHeight(TILE_HEIGHT);
        if (!down || !ground) {
            this.press = false;
            return;
        }
        this.press = true;
        this.at = ground;
    }
}

/** A player tapped the board. The player's own entity sends it to the board, which decides what it claimed. */
export class Tapped extends MatchEvent {
    player: PlayerID = noPlayer;
    at = Vec3.zero;
}
