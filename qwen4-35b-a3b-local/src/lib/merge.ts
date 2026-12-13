import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEEP = new Set(['position', 'normal', 'uv']);

/**
 * Bakes every static mesh under `root` into one mesh per material. Cuts draw calls
 * from hundreds of little boxes to a handful. Skips subtrees where `skip` is true
 * (animated parts), instanced meshes, multi-material meshes and anything with a
 * non-default render order.
 */
export function mergeStatic(root: THREE.Object3D, skip: (o: THREE.Object3D) => boolean = () => false): void {
  root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const victims: THREE.Mesh[] = [];

  const visit = (o: THREE.Object3D): void => {
    if (o !== root && skip(o)) return;
    const mesh = o as THREE.Mesh;
    if (
      mesh.isMesh &&
      !(o as THREE.InstancedMesh).isInstancedMesh &&
      !Array.isArray(mesh.material) &&
      mesh.renderOrder === 0
    ) {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!KEEP.has(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      g.morphAttributes = {};
      g.clearGroups();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld));
      const material = mesh.material as THREE.Material;
      let bucket = buckets.get(material);
      if (!bucket) {
        bucket = { geos: [], cast: false, receive: false };
        buckets.set(material, bucket);
      }
      bucket.geos.push(g);
      bucket.cast = bucket.cast || mesh.castShadow;
      bucket.receive = bucket.receive || mesh.receiveShadow;
      victims.push(mesh);
    }
    for (const child of o.children) visit(child);
  };
  visit(root);

  for (const mesh of victims) mesh.removeFromParent();
  for (const [material, bucket] of buckets) {
    const geometry = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    root.add(mesh);
  }
}