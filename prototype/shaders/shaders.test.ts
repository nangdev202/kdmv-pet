import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createFurShells,addTranslucency} from './petMaterials.ts';
import {createSwayingFur,createEyeMaterial,createContactShadow} from './pcMaterials.ts';
test('typed shader helpers construct materials and bounded instanced geometry without a GPU',()=>{
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,8,8),new THREE.MeshStandardMaterial());
  const fur=createFurShells(mesh,{layers:6});
  assert.equal(fur.geometry.instanceCount,6);
  assert.equal(fur.userData.uniforms.furLayers.value,6);
  const swaying=createSwayingFur(mesh,{layers:4});
  swaying.userData.update(1,1/60);
  assert.equal(swaying.geometry.instanceCount,4);
  assert.equal(addTranslucency(mesh.material),mesh.material);
  assert.ok(createEyeMaterial().isShaderMaterial);
  const contact=createContactShadow();
  contact.userData.update([new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],new THREE.Vector3(0,0.4,0));
  assert.equal(contact.material.uniforms.spots.value.length,5);
});
