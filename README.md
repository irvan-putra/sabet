# sabet

A one-tap two-player game for Build Club Jakarta: two people, one button each, and
the game decides who won.

Sixteen tiles in a square, one lit at a time, and the first tap on the lit tile
claims it. Thirty seconds, most tiles wins. It is a three.js scene in the browser,
with PurrNet's Cheetah netcode carrying the two players' taps.

It plays, on one machine or two. This is the first build: there is no sound, no
score kept between rounds, and it has not been tried on a real phone yet.

## Running it

Needs Node 24.22.1 or newer. The first `npm run dev` also downloads Cheetah's
compiler (about 70 MB) and builds the match to WebAssembly.

```
npm install
npm run dev
```

Open the address it prints, usually http://localhost:5173.

## Two players

One player presses **Open a room** and reads out the six-character code. The other
player opens the same address, types that code, and presses **Join**. Both machines
then play the same round: the lit tile, the clock and the score are the match's, and
each tap is ordered by when it was made rather than by when it arrived.

Whoever opens the room runs the match, so their screen sees each tile light a moment
before the other player's does. Two windows on one computer work the same way as two
computers.

`npm run build` builds the match and checks the types.

## What it does not have yet

- Sound, haptics, and a score that carries across rounds.
- A way back into a match after a dropped connection, beyond opening a room again.
- A run on a real phone. The board has been checked in a desktop browser at phone
  size, in portrait and in landscape.

## Credits

- [three.js](https://threejs.org) - the renderer, MIT licence.
- [PurrNet Cheetah](https://github.com/PurrNet/Cheetah) - the netcode, MIT licence.

Each keeps its own authorship and licence; none of it is this project's work.

## Licence

MIT. See [LICENSE](LICENSE).

## AI

## Roadmap

Open work, grouped by area. Each line is one issue and the issue holds the detail.

### The design

- [Asymmetric design: a dungeon master against the monsters, played as a run of rooms](https://github.com/irvan-putra/sabet/issues/1)

### The tap race

- [The tap race: shorter rounds, a spectator bar, a classic bot, and bot-vs-bot records](https://github.com/irvan-putra/sabet/issues/2)


Built with AI assistance at Irvan's direction. See [AI-DECLARATION.md](AI-DECLARATION.md).
