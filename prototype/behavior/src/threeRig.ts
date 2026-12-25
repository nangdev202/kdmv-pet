// Three.js adapter: builds a placeholder skeleton and applies a PetFrame to it.
// For a real GLB, map these bone names to yours and keep applyFrame's IK as is.
import * as THREE from 'three';
import { solveTwoBone } from './math.ts';
import type { PetFrame } from './types.ts';

const L1 = 0.45, L2 = 0.45;
const DOWN = new THREE.Vector3(0, -1, 0);

export function createRig() {
  const coat = new THREE.MeshStandardMaterial({ color: 0xc9854a, roughness: 0.85 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf0d9b5, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.2 });
  const root = new THREE.Group();

  const bone = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };
  const part = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material,
    x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const ball = (r: number) => new THREE.SphereGeometry(r, 24, 18);
  const capsule = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 12);

  const hips = bone(root, 0, 0.95, -0.42);
  hips.rotation.order = 'YXZ';
  const spine = bone(hips, 0, 0, 0.3);
  const chest = bone(spine, 0, 0, 0.36);
  const neck = bone(chest, 0, 0.1, 0.18);
  const head = bone(neck, 0, 0.3, 0.2);
  neck.rotation.order = head.rotation.order = 'YXZ';
  const jaw = bone(head, 0, -0.1, 0.16);
  // Names let the host tell which body region a ray hit.
  Object.entries({ hips, spine, chest, neck, head, jaw }).forEach(([name, b]) => { b.name = name; });

  part(hips, ball(0.31), coat);
  part(spine, ball(0.31), coat).scale.z = 1.25;
  const ribs = part(chest, ball(0.35), coat);
  part(neck, capsule(0.17, 0.36), coat, 0, 0.15, 0.1).rotation.x = 0.59;
  part(head, ball(0.31), coat, 0, 0.07, 0.02);
  part(head, ball(0.17), cream, 0, -0.02, 0.27);
  part(head, ball(0.065), dark, 0, 0.03, 0.45);
  part(jaw, ball(0.1), cream, 0, -0.02, 0.07).scale.set(1, 0.45, 1.3);
  const eyes = [-1, 1].map((s) => part(head, ball(0.055), dark, s * 0.13, 0.13, 0.28));
  const ears = [1, -1].map((s) => { // left, then right
    const ear = bone(head, s * 0.19, 0.3, -0.03);
    ear.name = 'ear';
    part(ear, new THREE.ConeGeometry(0.12, 0.28, 20), coat, 0, 0.1, 0).scale.z = 0.5;
    return { ear, side: s };
  });

  const tail: THREE.Bone[] = [];
  let parent: THREE.Object3D = hips;
  for (let i = 0; i < 4; i++) {
    const b = bone(parent, 0, i ? 0 : 0.1, i ? -0.18 : -0.24);
    b.name = 'tail';
    part(b, capsule(0.085 - i * 0.012, 0.18), i === 3 ? cream : coat, 0, 0, -0.09).rotation.x = Math.PI / 2;
    tail.push(b);
    parent = b;
  }

  // Leg order matches PetFrame.feet: front-left, front-right, rear-left, rear-right.
  const legs = [[chest, 1, -1], [chest, -1, -1], [hips, 1, 1], [hips, -1, 1]].map((spec) => {
    const [mount, side, bend] = spec as [THREE.Bone, number, number];
    const upper = bone(mount, side * 0.23, -0.08, 0);
    const lower = bone(upper, 0, -L1, 0);
    const paw = bone(lower, 0, -L2, 0);
    upper.name = lower.name = paw.name = 'leg';
    part(upper, capsule(0.11, L1), coat, 0, -L1 / 2, 0);
    part(lower, capsule(0.085, L2), coat, 0, -L2 / 2, 0);
    part(paw, ball(0.12), cream, 0, -0.01, 0.04).scale.set(1, 0.72, 1.3);
    return { upper, lower, paw, bend };
  });

  const hipWorld = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const aim = new THREE.Vector3();
  const forward = new THREE.Vector3();

  /** Point a bone's -Y axis along a world direction. */
  const pointAt = (b: THREE.Object3D, x: number, y: number, z: number) => {
    b.parent!.getWorldQuaternion(rotation).invert();
    b.quaternion.setFromUnitVectors(DOWN, aim.set(x, y, z).normalize().applyQuaternion(rotation));
    b.updateMatrixWorld(true);
  };

  function applyFrame(f: PetFrame): void {
    root.position.set(f.position.x, 0, f.position.z);
    root.rotation.y = f.yaw;
    hips.position.y = f.hipY;
    hips.rotation.set(f.pitch, f.curl * -0.3, f.roll);
    spine.rotation.y = chest.rotation.y = f.curl * 0.6;
    ribs.scale.setScalar(f.breath);
    neck.rotation.set(f.neck.pitch, f.neck.yaw, 0);
    head.rotation.set(f.head.pitch, f.head.yaw, f.head.roll);
    jaw.rotation.x = f.jaw;
    eyes.forEach((eye, i) => {
      eye.scale.y = Math.max(0.05, f.eyeOpen);
      eye.position.x = (i ? 0.13 : -0.13) + f.eyes.yaw * 0.05;
      eye.position.y = 0.13 - f.eyes.pitch * 0.05;
    });
    ears.forEach(({ ear, side }, i) => ear.rotation.set(-f.ears[i]! * 0.7, 0, -side * (0.3 + f.ears[i]! * 0.5)));
    tail.forEach((b, i) => b.rotation.set(f.tail[i]!.pitch, f.tail[i]!.yaw, 0));

    root.updateMatrixWorld(true);
    forward.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    legs.forEach((leg, i) => {
      leg.upper.getWorldPosition(hipWorld);
      const pole = { x: forward.x * leg.bend, y: 0, z: forward.z * leg.bend };
      const { joint, end } = solveTwoBone(hipWorld, f.feet[i]!, pole, L1, L2);
      pointAt(leg.upper, joint.x - hipWorld.x, joint.y - hipWorld.y, joint.z - hipWorld.z);
      pointAt(leg.lower, end.x - joint.x, end.y - joint.y, end.z - joint.z);
      // Keep the paw flat and facing forwards.
      leg.lower.getWorldQuaternion(rotation).invert();
      leg.paw.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, f.yaw).premultiply(rotation);
    });
  }

  return { root, applyFrame };
}
