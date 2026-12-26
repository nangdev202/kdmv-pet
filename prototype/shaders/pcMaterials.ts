// Desktop additions: fur that sways, a refracting eye, and analytic contact shadows.
import * as THREE from 'three';
import { createFurShells, type FurMesh, type FurOptions } from './petMaterials.ts';
export interface SwayingFurOptions extends FurOptions {wind?:THREE.Vector3;drag?:number;maxSway?:number}
export interface EyeOptions {iris?:THREE.ColorRepresentation;pupil?:number;light?:THREE.Vector3}
export interface ContactShadowOptions {size?:number;pawRadius?:number;strength?:number}

/** Shell fur with wind and follow-through. Call fur.userData.update(time, dt) once per frame. */
export function createSwayingFur(source:FurMesh, options:SwayingFurOptions = {}) {
  const { wind = new THREE.Vector3(0.012, 0, 0.004), drag = 0.03, maxSway = 0.04, ...furOptions } = options;
  const fur = createFurShells(source, { layers: 32, ...furOptions });
  const uniforms = { furTime: { value: 0 }, furWind: { value: new THREE.Vector3() }, furLag: { value: new THREE.Vector3() } };
  const base = fur.material.onBeforeCompile;
  fur.material.onBeforeCompile = (shader:Parameters<THREE.MeshStandardMaterial['onBeforeCompile']>[0], renderer:THREE.WebGLRenderer) => {
    base(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform float furTime; uniform vec3 furWind, furLag;\n${shader.vertexShader}`
      .replace('transformed.y -= vShell * vShell * furDroop;', `
      transformed.y -= vShell * vShell * furDroop;
      // Phase varies over the body, so gusts travel across the coat instead of moving it all at once.
      float phase = dot(position, vec3(7.0, 3.0, 5.0));
      float gust = 0.6 + 0.4 * sin(furTime * 2.1 + phase) + 0.15 * sin(furTime * 9.0 + phase * 3.0);
      transformed += (furWind * gust + furLag) * vShell * vShell; // roots stay put, tips move most`);
  };

  // Fur tips trail behind the body and spring back.
  const position = new THREE.Vector3(), last = new THREE.Vector3(), velocity = new THREE.Vector3();
  const lag = new THREE.Vector3(), lagSpeed = new THREE.Vector3(), target = new THREE.Vector3();
  const toObject = new THREE.Quaternion();
  let started = false;
  fur.userData.update = (time:number, dt:number) => {
    uniforms.furTime.value = time;
    fur.getWorldPosition(position);
    if (started && dt > 0) velocity.copy(position).sub(last).divideScalar(dt);
    last.copy(position);
    started = true;
    target.copy(velocity).multiplyScalar(-drag).clampLength(0, maxSway);
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      lagSpeed.addScaledVector(target.clone().sub(lag), 120 * h).multiplyScalar(Math.exp(-9 * h));
      lag.addScaledVector(lagSpeed, h);
    }
    // The shader works in object space.
    fur.getWorldQuaternion(toObject).invert();
    uniforms.furLag.value.copy(lag).applyQuaternion(toObject);
    uniforms.furWind.value.copy(wind).applyQuaternion(toObject);
  };
  return fur;
}

/**
 * One-sphere eye looking down its local +Z. The view ray is refracted at the cornea and meets an iris
 * plane set back inside, which gives real parallax. Add eyelids and a tear line as geometry.
 */
export function createEyeMaterial({ iris = 0x7a4a16, pupil = 0.38, light = new THREE.Vector3(0.4, 0.7, 0.6) }:EyeOptions = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      irisColor: { value: new THREE.Color(iris) },
      pupilSize: { value: pupil },                       // fraction of the iris; widen it when playful
      lightDirection: { value: light.clone().normalize() }, // world space
    },
    vertexShader: `
      uniform vec3 lightDirection;
      varying vec3 vLocal, vCamera, vLight;
      void main() {
        mat4 toLocal = inverse(modelMatrix);
        vLocal = normalize(position);
        vCamera = (toLocal * vec4(cameraPosition, 1.0)).xyz / length(position); // eye radius = 1
        vLight = normalize(mat3(toLocal) * lightDirection);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 irisColor;
      uniform float pupilSize;
      varying vec3 vLocal, vCamera, vLight;
      const float IRIS_Z = 0.78, IRIS_RADIUS = 0.56;
      void main() {
        vec3 normal = normalize(vLocal);
        vec3 view = normalize(vLocal - vCamera);
        vec3 inside = refract(view, normal, 1.0 / 1.376);              // cornea
        vec2 hit = (vLocal + inside * ((IRIS_Z - vLocal.z) / min(inside.z, -0.05))).xy / IRIS_RADIUS;
        float r = length(hit);
        float isIris = step(IRIS_Z, vLocal.z) * (1.0 - smoothstep(0.96, 1.04, r));

        float fibres = 0.8 + 0.2 * sin(atan(hit.y, hit.x) * 46.0 + sin(r * 21.0) * 2.0);
        vec3 iris = irisColor * fibres * mix(1.5, 0.6, r);
        iris *= 1.0 - 0.75 * smoothstep(0.78, 1.0, r);                 // dark limbal ring
        iris = mix(vec3(0.004), iris, smoothstep(pupilSize - 0.03, pupilSize + 0.03, r));
        // Light focused by the cornea brightens the side of the iris opposite the light.
        iris *= 1.0 + 0.8 * max(0.0, dot(hit, -vLight.xy));
        vec3 sclera = vec3(0.55, 0.48, 0.44) * (0.45 + 0.55 * max(0.0, dot(normal, vLight)));
        vec3 color = mix(sclera, iris, isIris);
        color *= 1.0 - 0.45 * smoothstep(0.1, 0.75, vLocal.y);         // shade from the upper lid

        // Wet surface: a tight catchlight from the outer sphere, plus a little Fresnel sheen.
        vec3 reflected = reflect(view, normal);
        color += vec3(3.0) * pow(max(dot(reflected, vLight), 0.0), 500.0);
        color += vec3(0.5, 0.6, 0.75) * (0.02 + 0.98 * pow(1.0 - max(dot(-view, normal), 0.0), 5.0)) * 0.5;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * Soft contact darkening under four paws and the belly, in one draw call and with no render pass.
 * update(paws, belly): world positions, with y as height above the floor (the floor is y = 0).
 */
export function createContactShadow({ size = 6, pawRadius = 0.17, strength = 0.6 }:ContactShadowOptions = {}) {
  const spots = Array.from({ length: 5 }, () => new THREE.Vector4(0, 10, 0, 0.1));
  const material = new THREE.ShaderMaterial({
    uniforms: { spots: { value: spots }, strength: { value: strength } },
    vertexShader: `
      varying vec2 vGround;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vGround = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec4 spots[5];   // x, height, z, radius
      uniform float strength;
      varying vec2 vGround;
      void main() {
        float light = 1.0;
        for (int i = 0; i < 5; i++) {
          float height = max(spots[i].y, 0.0);
          float radius = spots[i].w + height * 0.5;             // higher means wider and fainter
          vec2 d = (vGround - spots[i].xz) / radius;
          light *= 1.0 - strength * exp(-dot(d, d) * 1.6) * (1.0 - smoothstep(0.0, 0.9, height));
        }
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - light);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true, // avoids z-fighting with the floor
    polygonOffsetFactor: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), material);
  mesh.renderOrder = 1;
  mesh.userData.update = (paws:readonly THREE.Vector3[], belly:THREE.Vector3, bellyRadius = 0.45) => {
    paws.forEach((p, i) => spots[i].set(p.x, p.y, p.z, pawRadius));
    // The belly counts from its underside, and darkens more the closer it is to the floor.
    spots[4].set(belly.x, Math.max(0, belly.y - 0.3), belly.z, bellyRadius);
  };
  return mesh;
}
