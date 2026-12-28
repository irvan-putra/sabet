// Sabet's own visual language: a stone spirit with chipped edges, carved notches for eyes and a crack across its face.
// The colours are the game's warm palette; nothing here comes from another game's character.
import * as THREE from "three";
import { EMPTY, RED, BLUE } from "../match/board.js";

export const GROUND = "#14100d";
export const PLATE = "#221a14";
export const LINE = "#3a2e24";
export const INK = "#e8dcc8";
export const DIM = "#a89478";
export const WARM = "#c98a4b";
export const FUR = "#7a5238";
export const FUR_DARK = "#5c3c28";
export const FACE = "#8a6a4f";
/** The belly tone: the second side wears it, a shade under the face so the lit tile stays the brightest thing. */
export const CREAM = "#ceaa84";
export const MUZZLE = "#ffd9a0";
export const EYE_INK = "#1c1612";

/** The two sides, by the stone they wear: one brown, one cream. Owner numbers stay the match's RED and BLUE. */
export const SIDE_COLOURS: Record<number, string> = { [RED]: FUR, [BLUE]: CREAM };
export const SIDE_NAMES: Record<number, string> = { [RED]: "Brown", [BLUE]: "Cream" };
export const UNCLAIMED = "#3a2e24";

/** The stone's outline, in the 130 units the HTML faces are drawn in: chipped, wider at the base, no two sides alike. */
const STONE = "M20 56 L28 30 L54 17 L88 22 L112 40 L118 72 L104 106 L72 119 L38 110 L19 86 Z";
/** The crack, which is the first thing that lights: it runs across the face under the eyes. */
const CRACK = "M26 78 L48 72 L66 80 L88 70 L108 74";
/** The same outline in the 256 units the tile texture is drawn in. */
const STONE_256 =
    "M39 110 L55 59 L106 33 L173 43 L220 79 L232 142 L205 209 L142 234 L75 217 L37 169 Z";

/** A rounded box: the stone's shapes have no sharp corners, so neither does a tile. */
export function roundedBox(width: number, height: number, depth: number, radius: number): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    const x = -width / 2;
    const y = -depth / 2;
    const r = Math.min(radius, width / 2, depth / 2);
    shape.moveTo(x + r, y);
    shape.lineTo(x + width - r, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + r);
    shape.lineTo(x + width, y + depth - r);
    shape.quadraticCurveTo(x + width, y + depth, x + width - r, y + depth);
    shape.lineTo(x + r, y + depth);
    shape.quadraticCurveTo(x, y + depth, x, y + depth - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: height,
        bevelEnabled: true,
        bevelThickness: Math.min(0.04, height / 3),
        bevelSize: Math.min(0.04, width / 8),
        bevelSegments: 3,
        curveSegments: 8,
    });
    geometry.rotateX(-Math.PI / 2);
    geometry.computeBoundingBox();
    geometry.translate(0, -(geometry.boundingBox?.min.y ?? 0), 0);
    geometry.computeVertexNormals();
    return geometry;
}

/** The three faces a tile can wear. */
export type FaceState = "asleep" | "awake" | "claimed";

const FACE_SIZE = 256;
const textures = new Map<FaceState, THREE.CanvasTexture>();

/**
 * One face, drawn on the tile: carved notches for shut eyes, a warm glow for open ones, and the crack, which is the
 * thing that lights first. Same construction in the tiles and in the HTML faces, so a tile and the title agree.
 */
export function faceTexture(state: FaceState): THREE.CanvasTexture {
    const cached = textures.get(state);
    if (cached) return cached;

    const canvas = document.createElement("canvas");
    canvas.width = FACE_SIZE;
    canvas.height = FACE_SIZE;
    const d = canvas.getContext("2d")!;
    d.lineCap = "round";
    d.lineJoin = "round";

    // The stone itself, inlaid into the tile so the thing on the tile is Sabet and not a face on a square: the tile's
    // own colour still says who owns it, the stone sits a shade darker inside it.
    const stone = new Path2D(STONE_256);
    d.fillStyle = "rgba(28, 22, 18, 0.26)";
    d.fill(stone);
    d.strokeStyle = state === "awake" ? "rgba(255, 243, 214, 0.55)" : "rgba(28, 22, 18, 0.42)";
    d.lineWidth = 7;
    d.stroke(stone);

    if (state === "asleep") {
        // Carved notches, dimmed, so a tile that is not lit reads as one that is not looking.
        d.globalAlpha = 0.75;
        d.strokeStyle = EYE_INK;
        d.lineWidth = 14;
        d.beginPath();
        d.moveTo(66, 112);
        d.lineTo(106, 112);
        d.moveTo(150, 112);
        d.lineTo(190, 112);
        d.stroke();
    } else if (state === "awake") {
        // The crack lights first, then the eyes open with a warm catchlight.
        d.strokeStyle = MUZZLE;
        d.lineWidth = 9;
        d.globalAlpha = 0.95;
        d.beginPath();
        d.moveTo(50, 154);
        d.lineTo(94, 142);
        d.lineTo(130, 158);
        d.lineTo(174, 138);
        d.lineTo(212, 146);
        d.stroke();
        d.globalAlpha = 1;
        for (const cx of [86, 170]) {
            d.fillStyle = "#fff3d6";
            d.beginPath();
            d.ellipse(cx, 104, 28, 30, 0, 0, Math.PI * 2);
            d.fill();
            d.fillStyle = EYE_INK;
            d.beginPath();
            d.ellipse(cx, 108, 13, 14, 0, 0, Math.PI * 2);
            d.fill();
        }
        d.strokeStyle = EYE_INK;
        d.lineWidth = 10;
        d.beginPath();
        d.moveTo(104, 176);
        d.quadraticCurveTo(128, 190, 152, 176);
        d.stroke();
    } else {
        // Claimed: the same eyes shut the happy way, and the crack still warm.
        d.strokeStyle = EYE_INK;
        d.lineWidth = 13;
        for (const cx of [86, 170]) {
            d.beginPath();
            d.arc(cx, 118, 24, Math.PI, Math.PI * 2);
            d.stroke();
        }
        d.lineWidth = 10;
        d.beginPath();
        d.arc(128, 152, 40, Math.PI * 0.16, Math.PI * 0.84);
        d.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    textures.set(state, texture);
    return texture;
}

export type Mood = "calm" | "happy" | "sad";

/** Sabet's face as inline SVG, for the screens that are made of HTML rather than tiles. */
export function faceSvg(size: number, mood: Mood = "calm"): string {
    const eyes =
        mood === "sad"
            ? `<path d="M40 58 L58 62 M72 62 L90 58" stroke="${EYE_INK}" stroke-width="5" stroke-linecap="round" fill="none"/>
               <ellipse cx="50" cy="66" rx="5" ry="5" fill="${EYE_INK}"/><ellipse cx="80" cy="66" rx="5" ry="5" fill="${EYE_INK}"/>`
            : mood === "happy"
              ? `<path d="M42 62 Q50 52 58 62 M72 62 Q80 52 88 62" stroke="${EYE_INK}" stroke-width="5" stroke-linecap="round" fill="none"/>`
              : `<path d="M42 60 L58 60 M72 60 L88 60" stroke="${EYE_INK}" stroke-width="6" stroke-linecap="round" fill="none"/>`;
    const mouth =
        mood === "sad"
            ? `<path d="M56 92 Q65 86 74 92" stroke="${EYE_INK}" stroke-width="4" stroke-linecap="round" fill="none"/>`
            : mood === "happy"
              ? `<path d="M54 86 Q65 98 76 86" stroke="${EYE_INK}" stroke-width="4" stroke-linecap="round" fill="none"/>`
              : `<path d="M56 88 Q65 94 74 88" stroke="${EYE_INK}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    return `<svg viewBox="0 0 130 130" width="${size}" height="${size}" aria-hidden="true">
        <path d="${STONE}" fill="${FACE}" stroke="#5e4532" stroke-width="4" stroke-linejoin="round"/>
        <path d="${STONE}" fill="none" stroke="#a5825f" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="${CRACK}" stroke="#6f5239" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path d="M104 34 L110 46" stroke="#6f5239" stroke-width="3" fill="none" stroke-linecap="round"/>
        ${eyes}
        ${mouth}
    </svg>`;
}

/** Keeps the colours in one place for the HTML surfaces too. */
export const palette = {
    ground: GROUND,
    plate: PLATE,
    line: LINE,
    ink: INK,
    dim: DIM,
    warm: WARM,
    fur: FUR,
    furDark: FUR_DARK,
    face: FACE,
    cream: CREAM,
    muzzle: MUZZLE,
    eyeInk: EYE_INK,
    unclaimed: UNCLAIMED,
} as const;

export { EMPTY };
