// Mobile-friendly fur and translucency for Three.js (WebGL2). Both extend MeshStandardMaterial,
// so skinning, image-based lighting and tone mapping keep working.
import * as THREE from 'three';
export type FurMesh = THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]> | THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
export interface FurOptions { layers?:number; length?:number; density?:number; droop?:number; color?:THREE.ColorRepresentation }
export interface TranslucencyOptions { color?:THREE.ColorRepresentation; thickness?:number; strength?:number }

/**
 * Shell fur in ONE instanced draw call. Works on a Mesh or a SkinnedMesh; the geometry needs uv.
 * Add the result next to the normal skin mesh and, for a SkinnedMesh, bind the same skeleton.
 */
export function createFurShells(source:FurMesh, { layers = 12, length = 0.05, density = 110, droop = 0.015, color = 0xc9854a }:FurOptions = {}) {
  const geometry = new THREE.InstancedBufferGeometry();
  THREE.BufferGeometry.prototype.copy.call(geometry, source.geometry);
  geometry.instanceCount = layers;

  const uniforms = {
    furLayers: { value: layers }, // lower this and instanceCount together to drop quality
    furLength: { value: length },
    furDensity: { value: density },
    furDroop: { value: droop },
  };
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  material.alphaToCoverage = true; // softer strand edges; needs an antialiased (MSAA) target
  // Keep the canvas alpha untouched. Otherwise coverage is written into it and the page
  // behind shows through as a pale fringe around the pet.
  Object.assign(material, {
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      uniform float furLayers, furLength, furDroop;
      varying float vShell;
      varying vec2 vFurUv;
      ${shader.vertexShader}`.replace('#include <skinning_vertex>', `
      #include <skinning_vertex>
      // Outermost layer first, so it can hide the layers beneath it.
      vShell = 1.0 - float(gl_InstanceID) / furLayers;
      vFurUv = uv;
      transformed += normalize(objectNormal) * vShell * furLength;
      transformed.y -= vShell * vShell * furDroop; // gravity, in object space`);
    shader.fragmentShader = `
      uniform float furDensity;
      varying float vShell;
      varying vec2 vFurUv;
      // Demo noise. For shipping, sample a mipmapped noise texture: it shimmers far less.
      float furHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      ${shader.fragmentShader}`.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 cell = vFurUv * furDensity;
      float strand = furHash(floor(cell));                         // this strand's height, 0..1
      float radius = 0.7 * (1.0 - vShell / max(strand, 0.001));    // thinner towards the tip
      float coverage = clamp((radius - length(fract(cell) - 0.5)) / max(fwidth(cell.x), 0.001) + 0.5, 0.0, 1.0);
      if (coverage <= 0.01) discard;
      diffuseColor.rgb *= mix(0.55, 1.15, vShell);                 // darker roots, lighter tips
      diffuseColor.a = coverage;`).replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      // Without this, grazing-angle specular gives the silhouette a frosty white rim.
      reflectedLight.directSpecular *= 0.15;
      reflectedLight.indirectSpecular *= 0.15;`);
  };

  const shells = source instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(geometry, material) : new THREE.Mesh(geometry, material);
  if (source instanceof THREE.SkinnedMesh && shells instanceof THREE.SkinnedMesh) shells.bind(source.skeleton, source.bindMatrix);
  shells.frustumCulled = false;
  shells.userData.uniforms = uniforms;
  return shells;
}

/**
 * Cheap subsurface look for ears, nose and paw pads: light bleeding through from behind.
 * `thickness` is 0..1 (1 = thin). In production, read it per texel from a mask texture.
 * Uses the first directional light; shadows do not mask this term.
 */
export function addTranslucency<T extends THREE.MeshStandardMaterial>(material:T, { color = 0xff5a3c, thickness = 1, strength = 0.8 }:TranslucencyOptions = {}):T {
  const uniforms = {
    sssColor: { value: new THREE.Color(color) },
    sssAmount: { value: thickness * strength },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `
      uniform vec3 sssColor;
      uniform float sssAmount;
      ${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        vec3 L = directionalLights[0].direction;
        float through = pow(saturate(dot(geometryViewDir, -normalize(L + normal * 0.3))), 3.0);
        float wrap = saturate((dot(normal, L) + 0.5) / 1.5) - saturate(dot(normal, L));
        outgoingLight += sssColor * directionalLights[0].color * (through + wrap * 0.35) * sssAmount;
      #endif
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'pet-translucency';
  return material;
}
