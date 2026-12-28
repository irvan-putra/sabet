# sabet

A two-player tap game: sixteen tiles, one lit at a time, whoever taps it first claims it. Thirty seconds, most tiles wins.
The match runs the same on both machines, with prediction and rollback, so nothing is synced by hand.

## Docs

The API changes between versions, so write from the docs:

- PurrNet's MCP server, `https://purrnet.dev/api/mcp` (HTTP, no account). Find a page with `search_docs` and read it with
  `read_docs_page`. Pass product `cheetah` and engine `three-js`.
- Without it, `node_modules/@purrnet/cheetah/README.md` and the pages in its `docs` folder.

## Where things are

- `src/match/board.ts`: the match. Tiles, the lit tile, the clock, the score, and the `tap` command.
- `src/match/layout.ts`: the board's numbers, read by the match and the page alike.
- `src/view/stage.ts`: renderer, camera, lights, the plate the tiles stand on.
- `src/view/board.ts`: the sixteen tile meshes, coloured and lifted from the match's state each frame.
- `src/ui/lobby.ts`: opening a room, the code, joining.
- `src/ui/hud.ts`: score, clock, the end-of-round card.
- `src/main.ts`: loads the match, sends taps, runs the frame loop.
- `src/game/`: written by the build. Never edit it.

What decides the game (the tiles, the light, the score) belongs in the match. The page only draws it and takes the tap.

## Check your work

- `npm run build` builds the match and checks the types.
- `npm run dev` runs the game; a mistake shows over the page, at its line. Two players need two browser windows: open a
  room in one, type its code in the other.
