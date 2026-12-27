// One monster's run: what it holds in this room, and what it carries out of the rooms before.
import { Events, on, Simulated, type i32 } from "@purrnet/cheetah";

export class CryptMonster extends Simulated {
    /** Which monster this is, counting from 1. The room keeps tiles by this number, not by player. */
    seat: i32 = 0;
    /** What its tiles in this room are worth. */
    score: i32 = 0;
    /** Tiles carried out of the rooms before this one. A room the master holds takes all of it. */
    carried: i32 = 0;

    @on(Events.PlayerLeft) static leave(e: Events.PlayerLeft) {
        for (const monster of CryptMonster.findAll()) {
            if (monster.owner === e.player) monster.destroy();
        }
    }
}
