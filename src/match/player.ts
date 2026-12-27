// One of these for each player. Its only job is to hand that player's tap to the board, from the tick the tap was made
// on, so the board sees both players' taps in the same order on every machine.
import { Events, on, simulate, Simulated } from "@purrnet/cheetah";
import { Sabet } from "./board.js";
import { Tap, Tapped } from "./tap.js";

export class Player extends Simulated {
    @simulate hand(tap: Tap) {
        if (!tap.press) return;
        for (const board of Sabet.findAll()) board.send(Tapped, { player: this.owner, at: tap.at });
    }

    @on(Events.PlayerJoined) static join(e: Events.PlayerJoined) {
        for (const theirs of Player.findAll()) {
            if (theirs.owner === e.player) return; // they came back, and still have it
        }
        Player.spawn({ owner: e.player });
    }

    @on(Events.PlayerLeft) static leave(e: Events.PlayerLeft) {
        for (const player of Player.findAll()) {
            if (player.owner === e.player) player.destroy();
        }
    }
}
