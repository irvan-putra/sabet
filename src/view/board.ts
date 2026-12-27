// The sixteen tiles, drawn from the match's own state. The match says who owns each tile and which one is lit; this
// file only colours, lifts and pops them.
import * as THREE from "three";
import { BLUE, EMPTY, RED, type Sabet } from "../match/board.js";
import { TILE_HEIGHT, TILE_SIZE } from "../match/layout.js";

const EMPTY_COLOR = 0x2b3442;
const RED_COLOR = 0xe0524a;
const BLUE_COLOR = 0x4a8ce0;
const LIT_COLOR = 0xffd166;

/** What the board needs from the match each frame. */
export interface BoardState {
    tiles: ArrayLike<number>;
    lit: number;
    /** Counted claims, and the tile claimed last, for the flash. Optional: a board without a flash passes neither. */
    claims?: number;
    lastTile?: number;
}

export interface BoardView {
    group: THREE.Group;
    tiles: THREE.Mesh[];
    /** Colours and lifts every tile to match `state`, with `time` in seconds for the pulse. */
    show(state: BoardState, time: number): void;
}

/** The tap race's colours: nobody, red, blue. A game with more sides passes its own. */
const PALETTE = [EMPTY_COLOR, RED_COLOR, BLUE_COLOR];

/** Builds one mesh per tile, at the places the match gave. `palette[owner]` colours a tile, owner 0 being nobody. */
export function createBoard(
    centers: ArrayLike<{ x: number; y: number; z: number }>,
    palette: number[] = PALETTE,
): BoardView {
    const group = new THREE.Group();
    const geometry = new THREE.BoxGeometry(TILE_SIZE, TILE_HEIGHT, TILE_SIZE);
    const tiles: THREE.Mesh[] = [];
    for (let i = 0; i < centers.length; i++) {
        const center = centers[i];
        const tile = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({ color: EMPTY_COLOR, roughness: 0.6, metalness: 0.05 }),
        );
        tile.position.set(center.x, TILE_HEIGHT / 2, center.z);
        tile.castShadow = true;
        tile.receiveShadow = true;
        group.add(tile);
        tiles.push(tile);
    }

    let seenClaims = 0;
    let popAt = -100;

    function show(state: BoardState, time: number): void {
        if ((state.claims ?? 0) !== seenClaims) {
            seenClaims = state.claims ?? 0;
            popAt = time;
        }
        const pulse = 0.5 + 0.5 * Math.sin(time * 7);
        for (let i = 0; i < tiles.length; i++) {
            const tile = tiles[i];
            const material = tile.material as THREE.MeshStandardMaterial;
            const owner = state.tiles[i] ?? EMPTY;
            const lit = i === state.lit;
            material.color.setHex(palette[owner] ?? EMPTY_COLOR);
            if (lit) {
                material.emissive.setHex(LIT_COLOR);
                material.emissiveIntensity = 0.45 + 0.6 * pulse;
            } else {
                material.emissive.setHex(0x000000);
                material.emissiveIntensity = 0;
            }
            tile.position.y = TILE_HEIGHT / 2 + (lit ? 0.07 + 0.03 * pulse : 0);
            const since = time - popAt;
            const pop = i === state.lastTile && since >= 0 && since < 0.22 ? 1 + 0.2 * (1 - since / 0.22) : 1;
            tile.scale.setScalar(pop);
        }
    }

    return { group, tiles, show };
}

/** The board entity the page reads each frame, as the match last wrote it. */
export type BoardEntity = Sabet;
