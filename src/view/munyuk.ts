// munyuk's visual language, borrowed for this game's surfaces: the warm ground, the four fur tones, the round shapes
// and the two ways a face is built - a closed line, or a round eye with a white catchlight. The colours are the ones
// tools/make_spritesheet.py in github.com/irvan-putra/munyuk draws the monkey with, so a tile here is the same brown as
// its fur and the same cream as its face.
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
export const FACE = "#e2c4a0";
/** The belly tone: the second side wears it, a shade under the face so the lit tile stays the brightest thing. */
export const CREAM = "#ceaa84";
export const MUZZLE = "#f0d8b8";
export const EYE_INK = "#1c1612";

/** The two sides, by the fur they wear: one brown, one cream. Owner numbers stay the match's RED and BLUE. */
export const SIDE_COLOURS: Record<number, string> = { [RED]: FUR, [BLUE]: CREAM };
export const SIDE_NAMES: Record<number, string> = { [RED]: "Brown", [BLUE]: "Cream" };
export const UNCLAIMED = "#3a2e24";

/** A rounded box: the monkey's shapes have no corners, so neither does a tile. */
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
    // The shape lies in XY and extrudes along +Z; turn it so the extrusion points up, then drop it so its base sits
    // on y = 0 whatever the bevel added.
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

/** One face, drawn the way the monkey is drawn: an ink line for a shut eye, an ink circle with a white dot for an open one. */
export function faceTexture(state: FaceState): THREE.CanvasTexture {
    const cached = textures.get(state);
    if (cached) return cached;

    const canvas = document.createElement("canvas");
    canvas.width = FACE_SIZE;
    canvas.height = FACE_SIZE;
    const d = canvas.getContext("2d")!;
    d.lineCap = "round";
    d.lineJoin = "round";

    if (state === "asleep") {
        // The blink frame: two short lines, dimmed, so a tile that is not lit reads as one that is not looking.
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
        // Open eyes with the catchlight, and the muzzle with its nose and smile, as the sprite has them.
        for (const cx of [86, 170]) {
            d.fillStyle = EYE_INK;
            d.beginPath();
            d.ellipse(cx, 104, 26, 28, 0, 0, Math.PI * 2);
            d.fill();
            d.fillStyle = "#ffffff";
            d.beginPath();
            d.ellipse(cx - 7, 96, 9, 9, 0, 0, Math.PI * 2);
            d.fill();
        }
        d.fillStyle = MUZZLE;
        d.beginPath();
        d.ellipse(128, 172, 46, 32, 0, 0, Math.PI * 2);
        d.fill();
        d.fillStyle = EYE_INK;
        d.beginPath();
        d.ellipse(128, 162, 12, 9, 0, 0, Math.PI * 2);
        d.fill();
        d.strokeStyle = EYE_INK;
        d.lineWidth = 8;
        d.beginPath();
        d.arc(128, 172, 26, Math.PI * 0.18, Math.PI * 0.82);
        d.stroke();
    } else {
        // Claimed: the same eyes shut the happy way, and a wide smile.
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

/**
 * The monkey's head as inline SVG, for the screens that are made of HTML rather than tiles. Same construction as the
 * sprite: ears behind the head, a face inside the fur, round eyes with a catchlight, a muzzle with a nose and a smile.
 */
export function faceSvg(size: number, mood: Mood = "calm"): string {
    const eyes =
        mood === "sad"
            ? `<path d="M30 47 L48 43 M82 43 L100 47" stroke="${EYE_INK}" stroke-width="5" stroke-linecap="round" fill="none"/>
               <ellipse cx="39" cy="52" rx="5" ry="5" fill="${EYE_INK}"/><ellipse cx="91" cy="52" rx="5" ry="5" fill="${EYE_INK}"/>`
            : mood === "happy"
              ? `<path d="M30 48 Q39 38 48 48 M82 48 Q91 38 100 48" stroke="${EYE_INK}" stroke-width="5" stroke-linecap="round" fill="none"/>`
              : `<ellipse cx="39" cy="50" rx="9" ry="10" fill="${EYE_INK}"/><ellipse cx="91" cy="50" rx="9" ry="10" fill="${EYE_INK}"/>
                 <ellipse cx="36" cy="46" rx="3" ry="3" fill="#ffffff"/><ellipse cx="88" cy="46" rx="3" ry="3" fill="#ffffff"/>`;
    const mouth =
        mood === "sad"
            ? `<path d="M56 80 Q65 73 74 80" stroke="${EYE_INK}" stroke-width="4" stroke-linecap="round" fill="none"/>`
            : mood === "happy"
              ? `<path d="M54 74 Q65 86 76 74" stroke="${EYE_INK}" stroke-width="4" stroke-linecap="round" fill="none"/>`
              : `<path d="M55 75 Q65 83 75 75" stroke="${EYE_INK}" stroke-width="4" stroke-linecap="round" fill="none"/>`;
    return `<svg viewBox="0 0 130 130" width="${size}" height="${size}" aria-hidden="true">
        <ellipse cx="22" cy="40" rx="15" ry="16" fill="${FUR}"/>
        <ellipse cx="108" cy="40" rx="15" ry="16" fill="${FUR}"/>
        <ellipse cx="22" cy="40" rx="8" ry="9" fill="${FACE}"/>
        <ellipse cx="108" cy="40" rx="8" ry="9" fill="${FACE}"/>
        <ellipse cx="65" cy="58" rx="40" ry="38" fill="${FUR}"/>
        <ellipse cx="65" cy="60" rx="30" ry="28" fill="${FACE}"/>
        ${eyes}
        <ellipse cx="65" cy="76" rx="20" ry="14" fill="${MUZZLE}"/>
        <ellipse cx="65" cy="72" rx="5" ry="4" fill="${EYE_INK}"/>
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
