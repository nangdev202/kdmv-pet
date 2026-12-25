// Mouse raycasting: hover the head for curiosity, press or drag on head and back to pet.
import * as THREE from 'three';
import type { PetModel, Region } from '../models/PetModel.ts';

export interface InteractionHandlers {
  hover(point: THREE.Vector3 | null, region: Region | null): void;
  stroke(point: THREE.Vector3): void;
  /** Camera controls must be off while a stroke is in progress. */
  stroking(active: boolean): void;
}

export function createInteraction(element: HTMLElement, camera: THREE.Camera, model: () => PetModel, on: InteractionHandlers) {
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let active: number | null = null;
  let travelled = 0;
  let last = { x: 0, y: 0 };

  const cast = (e: PointerEvent) => {
    const box = element.getBoundingClientRect();
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(model().root, true)[0];
    return hit ? { point: hit.point, region: model().regionOf(hit) } : null;
  };

  const down = (e: PointerEvent) => {
    const hit = e.button === 0 ? cast(e) : null;
    if (!hit || hit.region === 'other') return; // the camera gets this press
    active = e.pointerId;
    travelled = 0;
    last = { x: e.clientX, y: e.clientY };
    element.setPointerCapture(e.pointerId);
    on.stroking(true);
    on.stroke(hit.point);
  };
  const move = (e: PointerEvent) => {
    const hit = cast(e);
    on.hover(hit?.point ?? null, hit?.region ?? null);
    element.style.cursor = active !== null ? 'grabbing' : hit && hit.region !== 'other' ? 'grab' : '';
    if (e.pointerId !== active) return;
    travelled += Math.hypot(e.clientX - last.x, e.clientY - last.y);
    last = { x: e.clientX, y: e.clientY };
    if (travelled > 50 && hit && hit.region !== 'other') {
      travelled = 0;
      on.stroke(hit.point);
    }
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    active = null;
    on.stroking(false);
  };
  const leave = () => on.hover(null, null);

  element.addEventListener('pointerdown', down, { capture: true });
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', up);
  element.addEventListener('pointerleave', leave);
  return () => {
    element.removeEventListener('pointerdown', down, { capture: true });
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', up);
    element.removeEventListener('pointercancel', up);
    element.removeEventListener('pointerleave', leave);
  };
}
