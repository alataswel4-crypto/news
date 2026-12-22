// earth.js — описание блока "земля" и константы мира
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export const BLOCK_SIZE = 1 / 80;        // 0.0125 м.е. — размер одного кубика
export const SUBCHUNK_WIDTH = 80;        // м.е.
export const SUBCHUNK_HEIGHT = 10;       // м.е.
export const CHUNK_SIZE = 80;            // м.е.
export const EARTH_HEIGHT = 400;         // верх земли (м.е.)
export const EARTH_SUBCHUNKS = 40;       // 400 / 10
export const EARTH_COLOR = 0x6b4a2b;

let _mat = null;
function earthMaterial() {
  if (!_mat) _mat = new THREE.MeshLambertMaterial({ color: EARTH_COLOR });
  return _mat;
}

export function isEarthSubchunk(sy) {
  return sy >= 0 && sy < EARTH_SUBCHUNKS;
}

export function subchunkCenter(sx, sy, sz) {
  return new THREE.Vector3(
    (sx + 0.5) * SUBCHUNK_WIDTH,
    (sy + 0.5) * SUBCHUNK_HEIGHT,
    (sz + 0.5) * SUBCHUNK_WIDTH
  );
}

export function createEarthMesh(sx, sy, sz) {
  const geom = new THREE.BoxGeometry(SUBCHUNK_WIDTH, SUBCHUNK_HEIGHT, SUBCHUNK_WIDTH);
  const mesh = new THREE.Mesh(geom, earthMaterial());
  mesh.position.copy(subchunkCenter(sx, sy, sz));
  mesh.visible = false; // включим, если это верхний невыкопанный
  return mesh;
}

export function createEarthBody(sx, sy, sz) {
  const c = subchunkCenter(sx, sy, sz);
  const half = new CANNON.Vec3(SUBCHUNK_WIDTH / 2, SUBCHUNK_HEIGHT / 2, SUBCHUNK_WIDTH / 2);
  return new CANNON.Body({
    mass: 0,
    type: CANNON.Body.STATIC,
    shape: new CANNON.Box(half),
    position: new CANNON.Vec3(c.x, c.y, c.z),
  });
}