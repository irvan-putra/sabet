// The sixteen tiles, drawn from the match's own state. The match says who owns each tile and which one is lit; this
// file only colours, lifts and pops them, and gives each one a face.
//
// The face is how a tile says what it is: shut eyes when nothing is happening on it, open eyes with the catchlight when
// it is the lit one, and the happy shut eyes once somebody has claimed it. That is Sabet's own two ways of drawing an
// eye - a carved notch and a warm open eye - so a board of tiles reads as a row of the same small stone spirit.
import * as THREE from "three";
import { EMPTY, type Sabet } from "../match/board.js";
import { TILE_HEIGHT, TILE_SIZE } from "../match/layout.js";
import { FUR, CREAM, UNCLAIMED, WARM, faceTexture, roundedBox, type FaceState } from "./sabet.js";

const EMPTY_COLOR = parseInt(UNCLAIMED.slice(1), 16);
const RED_COLOR = parseInt(FUR.slice(1), 16);
const BLUE_COLOR = parseInt(CREAM.slice(1), 16);
const LIT_COLOR = parseInt(WARM.slice(1), 16);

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

/** The tap race's colours: nobody, brown, cream. A game with more sides passes its own. */
const PALETTE = [EMPTY_COLOR, RED_COLOR, BLUE_COLOR];

/** The face sits on the tile's top, inset from the rounded edge so it never runs over one. */
const FACE_SPAN = TILE_SIZE * 0.68;

/** Builds one mesh per tile, at the places the match gave. `palette[owner]` colours a tile, owner 0 being nobody. */
export function createBoard(
    centers: ArrayLike<{ x: number; y: number; z: number }>,
    palette: number[] = PALETTE,
): BoardView {
    const group = new THREE.Group();
    const geometry = roundedBox(TILE_SIZE, TILE_HEIGHT, TILE_SIZE, 0.2);
    // The bevel pushes the top face above TILE_HEIGHT, so read it back rather than assuming where it is.
    const top = geometry.boundingBox?.max.y ?? TILE_HEIGHT;
    const faceGeometry = new THREE.PlaneGeometry(FACE_SPAN, FACE_SPAN);
    const tiles: THREE.Mesh[] = [];
    const faces: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
    const faceOf: FaceState[] = [];

    for (let i = 0; i < centers.length; i++) {
        const center = centers[i];
        const tile = new THREE.Mesh(
            geometry,
            new THREE.MeshStandardMaterial({ color: EMPTY_COLOR, roughness: 0.75, metalness: 0 }),
        );
        tile.position.set(center.x, 0, center.z);
        tile.castShadow = true;
        tile.receiveShadow = true;
        group.add(tile);
        tiles.push(tile);

        // A plane just above the tile's top, carrying only the ink: the tile's colour comes from the mesh underneath.
        const face = new THREE.Mesh(
            faceGeometry,
            new THREE.MeshBasicMaterial({
                map: faceTexture("asleep"),
                transparent: true,
                depthWrite: false,
                toneMapped: false,
            }),
        );
        face.rotation.x = -Math.PI / 2;
        face.position.set(center.x, top + 0.002, center.z);
        face.renderOrder = 1;
        group.add(face);
        faces.push(face);
        faceOf.push("asleep");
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
            // The lit tile takes the warm tone itself, so it is neither side's colour and nothing else on the board
            // glows. Its open eyes say the same thing again, in the language the tiles speak.
            material.color.setHex(lit ? LIT_COLOR : (palette[owner] ?? EMPTY_COLOR));
            if (lit) {
                material.emissive.setHex(LIT_COLOR);
                material.emissiveIntensity = 0.55 + 0.55 * pulse;
            } else {
                material.emissive.setHex(0x000000);
                material.emissiveIntensity = 0;
            }
            const lift = lit ? 0.07 + 0.03 * pulse : 0;
            tile.position.y = lift;

            const since = time - popAt;
            const pop = i === state.lastTile && since >= 0 && since < 0.22 ? 1 + 0.2 * (1 - since / 0.22) : 1;
            const wanted: FaceState = lit ? "awake" : owner === EMPTY ? "asleep" : "claimed";
            if (faceOf[i] !== wanted) {
                faceOf[i] = wanted;
                faces[i].material.map = faceTexture(wanted);
                faces[i].material.needsUpdate = true;
            }
            // The pop scales the tile up from its base, so the top face rises with it; the face rides along.
            faces[i].position.y = top * pop + lift + 0.002;

            tile.scale.setScalar(pop);
            faces[i].scale.setScalar(pop);
        }
    }

    return { group, tiles, show };
}

/** The board entity the page reads each frame, as the match last wrote it. */
export type BoardEntity = Sabet;
