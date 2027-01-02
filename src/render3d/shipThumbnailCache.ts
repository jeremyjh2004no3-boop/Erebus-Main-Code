import * as THREE from 'three';
import { KURAX_SHIPS } from '../data/kuraxShips';
import { buildShipModel } from './shipModels';
import {
  createStudioEnvironment,
  createThreeRenderer,
  disposeObject3D,
  releaseWebGLContext,
} from './threeCore';

function getStaticShipThumbnail(unitId: string): string | null {
  if (Object.prototype.hasOwnProperty.call(KURAX_SHIPS, unitId)) {
    return `/assets/ships/kurax/${unitId}.jpg`;
  }
  return null;
}

type ReadyListener = (dataUrl: string) => void;

const THUMB_W = 360;
const THUMB_H = 216;

const thumbCache = new Map<string, string>();
const listeners = new Map<string, Set<ReadyListener>>();
const queue: string[] = [];
const queuedSet = new Set<string>();

let pumpScheduled = false;
let offscreen: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  envTex: THREE.Texture;
  holder: THREE.Group;
  isSoftwareGl: boolean;
} | null = null;
let idleDisposeTimer: number | null = null;

function ensureOffscreen(): typeof offscreen {
  if (offscreen) return offscreen;
  if (typeof document === 'undefined') return null;

  try {
    const { renderer, isSoftwareGl } = createThreeRenderer('medium', false);
    renderer.setSize(THUMB_W, THUMB_H, false);
    renderer.setPixelRatio(1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d18);

    const envTex = createStudioEnvironment(renderer);
    scene.environment = envTex;
    scene.environmentIntensity = 0.34;

    const camera = new THREE.PerspectiveCamera(34, THUMB_W / THUMB_H, 0.5, 6500);

    // Three-point studio lighting matching ShipModelViewer for crisp 3D hulls
    const hemi = new THREE.HemisphereLight(0xa3caf5, 0x1a1512, 0.92);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xf8ede0, 1.85);
    key.position.set(160, 220, 150);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x5daee0, 0.72);
    rim.position.set(-190, 80, -140);
    scene.add(rim);

    const holder = new THREE.Group();
    scene.add(holder);

    offscreen = { renderer, scene, camera, envTex, holder, isSoftwareGl };
    return offscreen;
  } catch {
    return null;
  }
}

function disposeOffscreenNow(): void {
  if (idleDisposeTimer !== null) {
    window.clearTimeout(idleDisposeTimer);
    idleDisposeTimer = null;
  }
  if (!offscreen) return;
  disposeObject3D(offscreen.holder);
  offscreen.envTex.dispose();
  releaseWebGLContext(offscreen.renderer);
  offscreen = null;
}

function scheduleIdleDispose(): void {
  if (idleDisposeTimer !== null) window.clearTimeout(idleDisposeTimer);
  // Release the shared offscreen WebGL context after a quiet pause so GPU memory stays lean
  idleDisposeTimer = window.setTimeout(() => {
    if (queue.length === 0) disposeOffscreenNow();
  }, 4000);
}

function renderOneThumb(unitId: string): string | null {
  const ctx = ensureOffscreen();
  if (!ctx) return null;

  try {
    while (ctx.holder.children.length > 0) {
      const child = ctx.holder.children[0];
      ctx.holder.remove(child);
      disposeObject3D(child);
    }

    const built = buildShipModel(unitId);
    built.shieldMesh.visible = false;
    // Slight cruise intensity for subtle glowing engine cores in thumbnails
    const nt = 0.8;
    for (const ab of built.afterburners) {
      ab.outerMat.uniforms.uTime.value = nt + ab.phase;
      ab.outerMat.uniforms.uIntensity.value = 0.52;
      ab.innerMat.uniforms.uTime.value = nt + ab.phase * 1.2;
      ab.innerMat.uniforms.uIntensity.value = 0.65;
    }

    ctx.holder.add(built.root);
    built.body.updateMatrixWorld(true);

    const box = new THREE.Box3();
    built.body.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && !m.userData.isAfterburner && !m.userData.isDecal) {
        box.expandByObject(m);
      }
    });
    if (box.isEmpty()) box.setFromObject(built.body);

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const radius = Math.max(6, sphere.radius);

    // Classic elevated three-quarter ship portrait framing
    const maxDim = Math.max(size.x, size.y * 1.6, size.z, radius * 1.35);
    const dist = Math.max(radius * 2.15, maxDim * 1.28);
    ctx.camera.position.set(
      center.x + dist * 0.68,
      center.y + dist * 0.42,
      center.z + dist * 0.72
    );
    ctx.camera.lookAt(center);
    ctx.camera.updateMatrixWorld();

    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL('image/webp', 0.88);
    return dataUrl && dataUrl.length > 32 ? dataUrl : ctx.renderer.domElement.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    while (ctx.holder.children.length > 0) {
      const child = ctx.holder.children[0];
      ctx.holder.remove(child);
      disposeObject3D(child);
    }
  }
}

function pumpQueue(): void {
  pumpScheduled = false;
  if (queue.length === 0) {
    scheduleIdleDispose();
    return;
  }
  if (idleDisposeTimer !== null) {
    window.clearTimeout(idleDisposeTimer);
    idleDisposeTimer = null;
  }

  const ctx = ensureOffscreen();
  const batchSize = ctx?.isSoftwareGl ? 1 : 2;

  for (let i = 0; i < batchSize && queue.length > 0; i++) {
    const unitId = queue.shift()!;
    queuedSet.delete(unitId);
    if (thumbCache.has(unitId)) continue;

    const url = renderOneThumb(unitId);
    if (url) {
      thumbCache.set(unitId, url);
      const subs = listeners.get(unitId);
      if (subs) {
        listeners.delete(unitId);
        subs.forEach((fn) => fn(url));
      }
    } else {
      listeners.delete(unitId);
    }
  }

  if (queue.length > 0) {
    schedulePump();
  } else {
    scheduleIdleDispose();
  }
}

function schedulePump(): void {
  if (pumpScheduled) return;
  pumpScheduled = true;
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(pumpQueue);
  } else {
    setTimeout(pumpQueue, 16);
  }
}

export function getCachedShipThumbnail(unitId: string, _faction?: string): string | null {
  return getStaticShipThumbnail(unitId) ?? thumbCache.get(unitId) ?? null;
}

export function requestShipThumbnail(
  unitId: string,
  _faction?: string,
  priority = false
): Promise<string | null> {
  const staticThumb = getStaticShipThumbnail(unitId);
  if (staticThumb) return Promise.resolve(staticThumb);
  const cached = thumbCache.get(unitId);
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve) => {
    let settled = false;
    const unsub = subscribeShipThumbnail(
      unitId,
      (url) => {
        if (!settled) {
          settled = true;
          resolve(url);
        }
      },
      priority
    );
    window.setTimeout(() => {
      if (!settled) {
        settled = true;
        unsub();
        resolve(thumbCache.get(unitId) ?? null);
      }
    }, 15000);
  });
}

export function subscribeShipThumbnail(
  unitId: string,
  onReady: ReadyListener,
  priority = false
): () => void {
  const staticThumb = getStaticShipThumbnail(unitId);
  if (staticThumb) {
    onReady(staticThumb);
    return () => {};
  }
  const cached = thumbCache.get(unitId);
  if (cached) {
    onReady(cached);
    return () => {};
  }

  let subs = listeners.get(unitId);
  if (!subs) {
    subs = new Set();
    listeners.set(unitId, subs);
  }
  subs.add(onReady);

  if (!queuedSet.has(unitId)) {
    queuedSet.add(unitId);
    if (priority) queue.unshift(unitId);
    else queue.push(unitId);
  } else if (priority) {
    const idx = queue.indexOf(unitId);
    if (idx > 0) {
      queue.splice(idx, 1);
      queue.unshift(unitId);
    }
  }

  schedulePump();

  return () => {
    const set = listeners.get(unitId);
    if (!set) return;
    set.delete(onReady);
    if (set.size === 0) listeners.delete(unitId);
  };
}
