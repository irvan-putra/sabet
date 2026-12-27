import { defineConfig } from "vite";
import purr from "@purrnet/vite";

// purr() builds the match into src/game when the dev server starts and on each save; a mistake shows over the page.
export default defineConfig({
    plugins: [purr({ title: "sabet", tickRate: 60, maxPlayers: 2 })],
});
