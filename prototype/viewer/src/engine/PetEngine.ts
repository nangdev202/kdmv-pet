// Owns the frame loop. React only sends commands and reads snapshots, so it never renders per frame.
import * as THREE from 'three';
import { PetController } from '../../../behavior/src/controller.ts';
import type { ActionId, Needs, World } from '../../../behavior/src/types.ts';
import { loadPetModel } from '../models/loaded.ts';
import type { PetModel, Region } from '../models/PetModel.ts';
import { createPlaceholder } from '../models/placeholder.ts';
import { createInteraction } from './interaction.ts';
import { createHearts } from './particles.ts';
import { createStage } from './stage.ts';

export type Mood = 'Idle' | 'Happy' | 'Hungry' | 'Sleep';
const MOODS: Partial<Record<ActionId, Mood>> = { enjoy: 'Happy', fetch: 'Happy', beg: 'Hungry', eat: 'Hungry', sleep: 'Sleep' };

export interface Snapshot { mood: Mood; action: ActionId; needs: Needs; stats: string; message: string }
export type Command = 'feed' | 'pet' | 'play' | 'sleep' | 'hungry';

export function createPetEngine(container: HTMLElement, publish: (s: Snapshot) => void) {
  const stage = createStage(container);
  const { renderer, scene, camera } = stage;
  const hearts = createHearts(scene);
  let model: PetModel = createPlaceholder();
  let skeleton: THREE.SkeletonHelper | null = null;
  let showSkeleton = false;
  let overPet = false;
  let stroking = false;
  let message = 'Stroke its head or back. Drag elsewhere to orbit.';
  let lastRegion: Region | null = null;
  let disposed = false;

  const world: World = { camera: camera.position, hand: null, bowl: null, ball: null, ground: () => 0 };
  const pet = new PetController(world, { seed: Date.now() });

  const addModel = (next: PetModel) => {
    scene.remove(model.root);
    if (next !== model) model.dispose();
    model = next;
    scene.add(model.root);
    skeleton?.dispose();
    skeleton?.removeFromParent();
    skeleton = new THREE.SkeletonHelper(model.root);
    skeleton.visible = showSkeleton;
    const material = skeleton.material as THREE.LineBasicMaterial;
    material.depthTest = false;
    skeleton.renderOrder = 10;
    scene.add(skeleton);
  };
  addModel(model);

  const prop = (geometry: THREE.BufferGeometry, color: number) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
    mesh.castShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  // A warm patch the pet likes to nap in.
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  sun.position.set(-1.1, 0.005, -0.6);
  scene.add(sun);
  const sunSpot = { x: sun.position.x, y: 0, z: sun.position.z };
  world.sunSpot = sunSpot;

  // The cursor becomes a point on a plane facing the camera, one unit in front of the pet.
  const cursorRay = new THREE.Raycaster();
  const cursorPlane = new THREE.Plane();
  const cursorPoint = new THREE.Vector3();
  const toCamera = new THREE.Vector3();
  const setCursor = (clientX: number, clientY: number) => {
    const box = renderer.domElement.getBoundingClientRect();
    cursorRay.setFromCamera(new THREE.Vector2(
      ((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    toCamera.copy(camera.position).sub(model.root.position).setY(0).normalize();
    cursorPlane.setFromNormalAndCoplanarPoint(toCamera, cursorPoint.copy(model.root.position).add(toCamera));
    world.hand = cursorRay.ray.intersectPlane(cursorPlane, cursorPoint)
      ? { x: cursorPoint.x, y: Math.max(0, cursorPoint.y), z: cursorPoint.z } : null;
  };
  const onPointerMove = (e: PointerEvent) => setCursor(e.clientX, e.clientY);
  window.addEventListener('pointermove', onPointerMove);
  // Inside Electron the cursor is followed even outside the window.
  const stopCursorFeed = window.desktop?.onCursor(setCursor);

  const bowl = prop(new THREE.CylinderGeometry(0.26, 0.19, 0.13, 32), 0xd9546a);
  const ball = prop(new THREE.SphereGeometry(0.13, 24, 16), 0xc8e64c);
  const place = (mesh: THREE.Mesh, height: number) => {
    mesh.position.set((Math.random() - 0.5) * 2.6, height, Math.random() * 1.4);
    mesh.visible = true;
    return { x: mesh.position.x, y: height, z: mesh.position.z };
  };

  const point = (v: THREE.Vector3) => ({ x: v.x, y: v.y, z: v.z });
  const petAt = (at: THREE.Vector3) => {
    pet.notify({ type: 'pet' });
    hearts.emit(at);
  };

  // Registered before OrbitControls so that a press on the pet wins.
  const removeInteraction = createInteraction(renderer.domElement, camera, () => model, {
    hover(at, region) {
      overPet = at !== null;
      if (region === 'head' && lastRegion !== 'head') pet.glance(point(at!));
      lastRegion = region;
    },
    stroke: petAt,
    stroking(active) {
      stroking = active;
      controls.enabled = !active;
    },
  });
  const controls = stage.createControls();

  const timer = new THREE.Timer();
  let sincePublish = 1, frames = 0, elapsed = 0, stats = '';

  renderer.setAnimationLoop((now) => {
    timer.update(now);
    const real = timer.getDelta();
    const dt = Math.min(real, 0.05);
    const { frame, outcome } = pet.update(dt, world);
    if (outcome === 'ateFood') { world.bowl = null; bowl.visible = false; }
    if (outcome === 'fetchedBall') { world.ball = null; ball.visible = false; }
    model.apply(frame, dt);
    hearts.update(dt);
    stage.clampToGround(controls);
    controls.update();
    renderer.render(scene, camera);

    frames++;
    elapsed += real;
    if (elapsed >= 0.5) {
      stats = `${Math.round(frames / elapsed)} fps · ${renderer.info.render.calls} draws · ${Math.round(renderer.info.render.triangles / 1000)}k tris`;
      frames = elapsed = 0;
    }
    sincePublish += real;
    if (sincePublish >= 0.2) {
      sincePublish = 0;
      publish({ mood: MOODS[frame.action] ?? 'Idle', action: frame.action, needs: { ...pet.brain.needs }, stats, message });
    }
  });

  return {
    command(command: Command) {
      const needs = pet.brain.needs;
      if (command === 'feed') {
        if (needs.hunger < 0.2) message = 'Not hungry right now.';
        else { world.bowl = place(bowl, 0.065); message = 'Dinner is served.'; }
      } else if (command === 'pet') {
        petAt(model.root.position.clone().setY(1.5));
        message = 'Good pet!';
      } else if (command === 'play') {
        if (needs.energy <= 0.2) message = 'Too tired to play.';
        else { world.ball = place(ball, 0.13); message = 'Fetch!'; }
      } else if (command === 'sleep') {
        if (pet.brain.action === 'sleep') {
          pet.notify({ type: 'sound', position: point(camera.position), loudness: 1 });
          message = 'Waking up.';
        } else { needs.energy = 0.05; message = 'Getting sleepy.'; }
      } else {
        needs.hunger = 0.95;
        world.bowl = null;
        bowl.visible = false;
        message = 'Its tummy rumbles.';
      }
    },
    setSkeleton(on: boolean) { showSkeleton = on; if (skeleton) skeleton.visible = on; },
    setCompanion(on: boolean) {
      stage.setCompanion(on);
      sun.visible = !on;
      world.sunSpot = on ? null : sunSpot;
    },
    /** True when the cursor is on the pet, for desktop click-through. */
    get wantsMouse() { return overPet || stroking; },
    async openFile(file: File) {
      const url = URL.createObjectURL(file);
      try {
        if (/\.hdr$/i.test(file.name)) await stage.loadHdr(url);
        else {
          const next = await loadPetModel(url, file.name);
          if (disposed) return next.dispose();
          addModel(next);
        }
        message = `Loaded ${file.name}.`;
      } catch (error) {
        console.warn(error);
        message = `Could not load ${file.name}.`;
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      removeInteraction();
      window.removeEventListener('pointermove', onPointerMove);
      stopCursorFeed?.();
      sun.geometry.dispose();
      sun.material.dispose();
      controls.dispose();
      hearts.dispose();
      skeleton?.dispose();
      model.dispose();
      for (const mesh of [bowl, ball]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      stage.dispose();
    },
  };
}

export type PetEngine = ReturnType<typeof createPetEngine>;
