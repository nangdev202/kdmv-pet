import * as THREE from 'three';
import { createRig } from '../../../behavior/src/threeRig.ts';
import { disposeTree, regionForBone, type PetModel } from './PetModel.ts';

/** The built-in articulated dog, driven bone by bone with leg IK. */
export function createPlaceholder(): PetModel {
  const rig = createRig();
  rig.root.traverse((o) => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
  return {
    root: rig.root,
    apply: (frame) => rig.applyFrame(frame),
    regionOf(hit) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.name) return regionForBone(o.name);
      return 'other';
    },
    dispose: () => disposeTree(rig.root),
  };
}
