// Pooled heart particles: one draw call, no allocation while petting.
import * as THREE from 'three';

const COUNT = 60;
const LIFE = 1.2;

export function createHearts(scene: THREE.Scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.font = '50px serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('❤️', 32, 36);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;

  const positions = new Float32Array(COUNT * 3).fill(-100); // parked out of sight
  const ages = new Float32Array(COUNT).fill(LIFE);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ map, size: 0.2, transparent: true, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;

  return {
    emit(at: THREE.Vector3, amount = 2) {
      for (let n = 0; n < amount; n++) {
        const i = next++ % COUNT;
        ages[i] = 0;
        positions.set([at.x + (Math.random() - 0.5) * 0.3, at.y + 0.1, at.z + (Math.random() - 0.5) * 0.3], i * 3);
      }
    },
    update(dt: number) {
      for (let i = 0; i < COUNT; i++) {
        if (ages[i]! >= LIFE) continue;
        ages[i]! += dt;
        positions[i * 3 + 1] = ages[i]! >= LIFE ? -100 : positions[i * 3 + 1]! + dt * 0.55;
      }
      geometry.attributes.position!.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
