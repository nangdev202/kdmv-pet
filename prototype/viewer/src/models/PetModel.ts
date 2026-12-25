// The one contract a model must meet. The engine knows nothing else about it.
import * as THREE from 'three';
import type { PetFrame } from '../../../behavior/src/types.ts';

export type Region = 'head' | 'back' | 'other';

export interface PetModel {
  root: THREE.Object3D;
  apply(frame: PetFrame, dt: number): void;
  regionOf(hit: THREE.Intersection): Region;
  dispose(): void;
}

export const regionForBone = (name: string): Region =>
  /head|neck|jaw|ear|muzzle/i.test(name) ? 'head' : /spine|chest|hips|back|pelvis|tail/i.test(name) ? 'back' : 'other';

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
  });
}
