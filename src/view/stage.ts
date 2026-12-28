// The page's three.js scene: the camera, the light and the board's base plate. Nothing here is part of the match.
import * as THREE from "three";
import { TILE_GAP, TILES, TILE_SIZE } from "../match/layout.js";
import { GROUND, PLATE, roundedBox } from "./munyuk.js";

/** The board's width in world units: four tiles and the gaps between them. */
export const BOARD_SPAN = TILES * (TILE_SIZE + TILE_GAP);

export interface Stage {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
}

/** Builds the renderer, the scene and a three-quarter camera that sees the whole board. */
export function createStage(canvas: HTMLCanvasElement, pull = 1): Stage {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(GROUND);

    // Three-quarter view: high enough to read all sixteen tiles, low enough that they have sides and a near and far row.
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
    camera.position.set(0, BOARD_SPAN * 2.74 * pull, BOARD_SPAN * 2.0 * pull);
    camera.lookAt(0, -0.35, 0);

    scene.add(new THREE.HemisphereLight("#f6e3c4", "#241a12", 1.5));
    const sun = new THREE.DirectionalLight("#ffd9a8", 2.3);
    sun.position.set(-BOARD_SPAN * 0.8, BOARD_SPAN * 1.6, BOARD_SPAN * 0.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = BOARD_SPAN * 4;
    const reach = BOARD_SPAN * 0.8;
    sun.shadow.camera.left = -reach;
    sun.shadow.camera.right = reach;
    sun.shadow.camera.top = reach;
    sun.shadow.camera.bottom = -reach;
    sun.shadow.bias = -0.0006;
    scene.add(sun);

    // The plate the tiles stand on. Its top is y = 0, so a tile's middle is half its height up. Rounded like a tile,
    // and the colour of the monkey's dark fur, so the board reads as one object rather than sixteen floating on a void.
    const plate = new THREE.Mesh(
        roundedBox(BOARD_SPAN + 0.7, 0.3, BOARD_SPAN + 0.7, 0.5),
        new THREE.MeshStandardMaterial({ color: PLATE, roughness: 0.95, metalness: 0 }),
    );
    plate.position.y = -0.3;
    plate.receiveShadow = true;
    scene.add(plate);

    return { renderer, scene, camera };
}

/** Sizes the renderer to the square frame it sits in. The camera's aspect stays 1 in both orientations. */
export function fitStage(stage: Stage, canvas: HTMLCanvasElement): void {
    const side = Math.max(1, Math.floor(canvas.clientWidth));
    const pixelRatio = stage.renderer.getPixelRatio();
    if (canvas.width === Math.floor(side * pixelRatio) && canvas.height === Math.floor(side * pixelRatio)) return;
    stage.renderer.setSize(side, side, false);
    stage.camera.aspect = 1;
    stage.camera.updateProjectionMatrix();
}
