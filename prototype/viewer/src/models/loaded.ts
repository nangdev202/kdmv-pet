// Loader hook for real rigged models (.glb, .gltf, .fbx). Clips are matched by name.
// The model should face +Z. Edit CLIPS to match your asset's naming.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PetFrame } from '../../../behavior/src/types.ts';
import { disposeTree, regionForBone, type PetModel } from './PetModel.ts';

const CLIPS = {
  idle: /idle|breath|stand/i, walk: /walk/i, happy: /happy|wag|joy|jump/i,
  hungry: /sniff|hungry|beg/i, eat: /eat|bite/i, sleep: /sleep|lie|lay|rest/i,
};
type Clip = keyof typeof CLIPS;
const BY_ACTION: Record<PetFrame['action'], Clip> = {
  idle: 'idle', wander: 'idle', approach: 'happy', investigate: 'hungry', seekAttention: 'happy', beg: 'hungry',
  eat: 'eat', fetch: 'happy', enjoy: 'happy', sleep: 'sleep', wake: 'idle',
};

export async function loadPetModel(url: string, fileName: string): Promise<PetModel> {
  let model: THREE.Object3D;
  let animations: THREE.AnimationClip[];
  if (/\.fbx$/i.test(fileName)) {
    model = await new FBXLoader().loadAsync(url);
    animations = model.animations;
  } else {
    const gltf = await new GLTFLoader().loadAsync(url);
    model = gltf.scene;
    animations = gltf.animations;
  }

  // Normalise to 1.6 units tall, centred, feet on the ground.
  model.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = 1.6 / (size.y || 1);
  model.scale.multiplyScalar(scale);
  model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z).multiplyScalar(scale));
  const root = new THREE.Group();
  root.add(model);

  let head: THREE.Object3D | undefined;
  const blinks: [THREE.Mesh, number][] = [];
  model.traverse((o) => {
    if (!head && o instanceof THREE.Bone && /head/i.test(o.name)) head = o;
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    for (const [name, index] of Object.entries(o.morphTargetDictionary ?? {})) {
      if (/blink|eyes?_?close/i.test(name)) blinks.push([o, index]);
    }
  });

  const mixer = new THREE.AnimationMixer(model);
  const actions: Partial<Record<Clip, THREE.AnimationAction>> = {};
  for (const [name, pattern] of Object.entries(CLIPS) as [Clip, RegExp][]) {
    const clip = animations.find((c) => pattern.test(c.name));
    if (clip) actions[name] = mixer.clipAction(clip);
  }
  const fallback = actions.idle ?? (animations[0] && mixer.clipAction(animations[0]));
  let current: THREE.AnimationAction | undefined;

  const animated = head?.quaternion.clone();
  const parentWorld = new THREE.Quaternion();
  const look = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const last = new THREE.Vector3();

  return {
    root,
    apply(frame, dt) {
      const speed = dt > 0 ? Math.hypot(frame.position.x - last.x, frame.position.z - last.z) / dt : 0;
      last.set(frame.position.x, 0, frame.position.z);
      root.position.set(frame.position.x, 0, frame.position.z);
      root.rotation.y = frame.yaw;

      const wanted = (speed > 0.15 && actions.walk) || actions[BY_ACTION[frame.action]] || fallback;
      if (wanted && wanted !== current) {
        wanted.reset().fadeIn(0.35).play();
        current?.fadeOut(0.35);
        current = wanted;
      }
      if (head && animated) head.quaternion.copy(animated); // remove last frame's gaze
      mixer.update(dt);
      if (head?.parent && animated) {
        animated.copy(head.quaternion);
        root.updateMatrixWorld(true);
        // Additive gaze and head tilt in world space, so it works whatever the bone's local axes are.
        head.parent.getWorldQuaternion(parentWorld);
        look.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, frame.head.yaw + frame.neck.yaw);
        look.multiply(new THREE.Quaternion().setFromAxisAngle(
          axis.set(Math.sin(frame.yaw), 0, Math.cos(frame.yaw)), frame.head.roll));
        head.quaternion.premultiply(parentWorld.clone().invert().multiply(look).multiply(parentWorld));
      }
      for (const [mesh, index] of blinks) mesh.morphTargetInfluences![index] = 1 - Math.min(1, frame.eyeOpen);
    },
    regionOf(hit) {
      const mesh = hit.object;
      if (mesh instanceof THREE.SkinnedMesh && hit.face) {
        // The bone with the most weight on the vertex that was hit.
        const indices = mesh.geometry.getAttribute('skinIndex');
        const weights = mesh.geometry.getAttribute('skinWeight');
        let best = 0;
        for (let i = 1; i < 4; i++) {
          if (weights.getComponent(hit.face.a, i) > weights.getComponent(hit.face.a, best)) best = i;
        }
        return regionForBone(mesh.skeleton.bones[indices.getComponent(hit.face.a, best)]?.name ?? '');
      }
      return regionForBone(mesh.name);
    },
    dispose() {
      mixer.stopAllAction();
      disposeTree(root);
    },
  };
}
