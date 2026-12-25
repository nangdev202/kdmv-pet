// Demo scene: hilly ground, cursor as the user's hand, and a live view of the utility scores.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PetController } from './src/controller.ts';
import { createRig } from './src/threeRig.ts';
import type { World } from './src/types.ts';

const ground = (x: number, z: number) => 0.09 * Math.sin(x * 2.1) * Math.cos(z * 1.8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
camera.position.set(3.2, 2.6, 4.8);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.7, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 3;
controls.maxDistance = 10;
controls.maxPolarAngle = Math.PI * 0.48;

scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
const sun = new THREE.DirectionalLight(0xfff0dd, 2.2);
sun.position.set(3, 5, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);

const terrain = new THREE.PlaneGeometry(10, 10, 120, 120).rotateX(-Math.PI / 2);
const points = terrain.getAttribute('position') as THREE.BufferAttribute;
for (let i = 0; i < points.count; i++) points.setY(i, ground(points.getX(i), points.getZ(i)));
terrain.computeVertexNormals();
const floor = new THREE.Mesh(terrain, new THREE.MeshStandardMaterial({ color: 0x66749c, roughness: 0.95 }));
floor.receiveShadow = true;
scene.add(floor);

const marker = (geometry: THREE.BufferGeometry, color: number) => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  mesh.visible = false;
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
};
const bowl = marker(new THREE.CylinderGeometry(0.26, 0.19, 0.13, 28), 0xd9546a);
const ball = marker(new THREE.SphereGeometry(0.13, 20, 14), 0xc8e64c);
const hand = marker(new THREE.SphereGeometry(0.06, 12, 8), 0xffffff);

const world: World = { camera: camera.position, hand: null, bowl: null, ball: null, ground };
const sunSpot = { x: -1.1, y: 0, z: -0.6 };
const sun_patch = new THREE.Mesh(
  new THREE.CircleGeometry(0.6, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.3, depthWrite: false }),
);
sun_patch.position.set(sunSpot.x, ground(sunSpot.x, sunSpot.z) + 0.11, sunSpot.z);
scene.add(sun_patch);
world.sunSpot = sunSpot;
const rig = createRig();
scene.add(rig.root);
const pet = new PetController(world, { seed: Date.now() });

const place = (mesh: THREE.Mesh, lift: number) => {
  const x = (Math.random() - 0.5) * 3, z = Math.random() * 1.5;
  mesh.position.set(x, ground(x, z) + lift, z);
  mesh.visible = true;
  return { x, y: mesh.position.y, z };
};
const on = (id: string, action: () => void) => document.getElementById(id)!.addEventListener('click', action);
on('feed', () => { world.bowl = place(bowl, 0.06); });
on('ball', () => { world.ball = place(ball, 0.13); });
on('call', () => pet.notify({ type: 'sound', position: camera.position.clone(), loudness: 1 }));
on('tire', () => { pet.brain.needs.energy = 0.05; });

// The cursor is the hand. A click on the pet strokes it; a click on the ground is a tap.
const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pressed = { x: 0, y: 0 };
const cast = (e: PointerEvent) => {
  pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(pointer, camera);
  return { pet: ray.intersectObject(rig.root)[0], floor: ray.intersectObject(floor)[0] };
};
renderer.domElement.addEventListener('pointermove', (e) => {
  const hit = cast(e);
  const point = hit.pet?.point ?? hit.floor?.point.clone().setY(hit.floor.point.y + 0.4);
  world.hand = point ? { x: point.x, y: point.y, z: point.z } : null;
  hand.visible = Boolean(point) && !hit.pet;
  if (point) hand.position.copy(point);
});
renderer.domElement.addEventListener('pointerleave', () => { world.hand = null; hand.visible = false; });
renderer.domElement.addEventListener('pointerdown', (e) => { pressed = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 6) return; // that was an orbit drag
  const hit = cast(e);
  if (hit.pet) pet.notify({ type: 'pet' });
  else if (hit.floor) pet.notify({ type: 'tap', position: hit.floor.point.clone() });
});

const resize = () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
};
addEventListener('resize', resize);
resize();

const hud = document.getElementById('hud')!;
const bar = (v: number) => '█'.repeat(Math.round(v * 10)).padEnd(10, '·');
const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const { frame, outcome } = pet.update(timer.getDelta(), world);
  if (outcome === 'ateFood') { world.bowl = null; bowl.visible = false; }
  if (outcome === 'fetchedBall') { world.ball = null; ball.visible = false; }
  rig.applyFrame(frame);
  controls.update();
  renderer.render(scene, camera);

  const top = Object.entries(pet.brain.scores).sort((a, b) => b[1] - a[1]).slice(0, 4);
  hud.textContent = [
    `action  ${frame.action}`,
    ...Object.entries(pet.brain.needs).map(([k, v]) => `${k.padEnd(10)}${bar(v)}`),
    '',
    ...top.map(([k, v]) => `${k.padEnd(14)}${v.toFixed(2)}`),
  ].join('\n');
});

Object.assign(window, { demo: { pet, world } }); // for the console and automated checks
