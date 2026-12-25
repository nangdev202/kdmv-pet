// Renderer, camera, controls and lighting.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export function createStage(container: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.append(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  const backdrop = new THREE.Color(0x232940);
  scene.background = backdrop;

  // Built-in studio environment until an .hdr file is loaded.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  scene.environmentIntensity = 0.55;

  const light = (color: number, intensity: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  const key = light(0xfff1dd, 2.2, 3, 5, 3);
  light(0xcfdcff, 0.6, -4, 2, 2);  // fill
  light(0x8fb4ff, 2.8, -2, 3, -4); // rim
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 14 });

  const disc = new THREE.CircleGeometry(4, 64).rotateX(-Math.PI / 2);
  const solid = new THREE.MeshStandardMaterial({ color: 0x57618a, roughness: 0.95 });
  const shadowOnly = new THREE.ShadowMaterial({ opacity: 0.28 }); // companion mode: only the shadow shows
  const floor = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(disc, solid);
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  camera.position.set(3.4, 2.2, 4.8);

  /** Call after any capture-phase pointer handlers, so they can claim a press first. */
  const createControls = () => {
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.8, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.8;
    controls.maxDistance = 9;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.screenSpacePanning = false; // right-drag pans along the ground
    return controls;
  };

  /** Keep the view above the floor and near the play area, also while panning. */
  const clampToGround = (controls: OrbitControls) => {
    const t = controls.target;
    const x = THREE.MathUtils.clamp(t.x, -2, 2), y = THREE.MathUtils.clamp(t.y, 0.3, 1.4), z = THREE.MathUtils.clamp(t.z, -2, 2);
    camera.position.add(new THREE.Vector3(x - t.x, y - t.y, z - t.z));
    t.set(x, y, z);
    camera.position.y = Math.max(0.25, camera.position.y);
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    renderer, scene, camera, createControls, clampToGround,
    setCompanion(on: boolean) {
      scene.background = on ? null : backdrop;
      renderer.setClearAlpha(on ? 0 : 1);
      floor.material = on ? shadowOnly : solid;
    },
    async loadHdr(url: string) {
      const texture = await new HDRLoader().loadAsync(url);
      scene.environment?.dispose();
      scene.environment = pmrem.fromEquirectangular(texture).texture;
      texture.dispose();
    },
    dispose() {
      observer.disconnect();
      scene.environment?.dispose();
      pmrem.dispose();
      disc.dispose();
      solid.dispose();
      shadowOnly.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
