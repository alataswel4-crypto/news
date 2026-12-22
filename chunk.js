// chunks.js — менеджер чанков/субчанков
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  SUBCHUNK_WIDTH, SUBCHUNK_HEIGHT, EARTH_SUBCHUNKS,
  isEarthSubchunk, createEarthMesh, createEarthBody, subchunkCenter
} from './earth.js';

export function key(sx, sy, sz) { return `${sx},${sy},${sz}`; }

export class ChunkManager {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.world = physicsWorld;
    this.subchunks = new Map();   // key -> { sx, sy, sz, mesh, body, dug }
    this.dugKeys = new Set();     // выкопанные субчанки (переживают выгрузку)
    this.radiusChunks = 1;        // ±1 чанк по XZ
  }

  // список координат субчанков, которые должны быть загружены
  _desired(playerPos) {
    const cx = Math.floor(playerPos.x / SUBCHUNK_WIDTH);
    const cz = Math.floor(playerPos.z / SUBCHUNK_WIDTH);
    const r = this.radiusChunks;
    const out = [];
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let sy = 0; sy < EARTH_SUBCHUNKS; sy++) {
          out.push({ sx: cx + dx, sy, sz: cz + dz });
        }
      }
    }
    return out;
  }

  update(playerPos) {
    const desired = this._desired(playerPos);
    const want = new Set(desired.map(c => key(c.sx, c.sy, c.sz)));

    // выгрузить лишнее
    for (const [k, sc] of this.subchunks) {
      if (!want.has(k)) { this._unload(sc); this.subchunks.delete(k); }
    }
    // загрузить недостающее
    for (const c of desired) {
      const k = key(c.sx, c.sy, c.sz);
      if (!this.subchunks.has(k) && !this.dugKeys.has(k)) {
        this._load(c.sx, c.sy, c.sz, k);
      }
    }
    // обновить видимость (верхний невыкопанный в каждой колонке)
    this._refreshVisibility(desired);
  }

  _load(sx, sy, sz, k) {
    const mesh = createEarthMesh(sx, sy, sz);
    this.scene.add(mesh);
    const body = createEarthBody(sx, sy, sz);
    this.world.addBody(body);
    this.subchunks.set(k, { sx, sy, sz, mesh, body, dug: false });
  }

  _unload(sc) {
    if (sc.mesh) { this.scene.remove(sc.mesh); sc.mesh.geometry.dispose(); }
    if (sc.body) this.world.removeBody(sc.body);
  }

  _refreshVisibility(desired) {
    // для каждой колонки XZ ищем максимальный невыкопанный sy
    const cols = new Map(); // "sx,sz" -> max sy
    for (const c of desired) {
      const k = key(c.sx, c.sy, c.sz);
      if (this.dugKeys.has(k)) continue;
      const ck = `${c.sx},${c.sz}`;
      if (!cols.has(ck) || c.sy > cols.get(ck)) cols.set(ck, c.sy);
    }
    for (const [k, sc] of this.subchunks) {
      const ck = `${sc.sx},${sc.sz}`;
      sc.mesh.visible = (cols.get(ck) === sc.sy);
    }
  }

  // копнуть в мировой точке (x, z) — убирает верхний невыкопанный субчанк
  digAt(x, z) {
    const sx = Math.floor(x / SUBCHUNK_WIDTH);
    const sz = Math.floor(z / SUBCHUNK_WIDTH);
    let top = null;
    for (const sc of this.subchunks.values()) {
      if (sc.sx === sx && sc.sz === sz && !this.dugKeys.has(key(sc.sx, sc.sy, sc.sz))) {
        if (!top || sc.sy > top.sy) top = sc;
      }
    }
    if (!top) return false;
    this.dugKeys.add(key(top.sx, top.sy, top.sz));
    this._unload(top);
    this.subchunks.delete(key(top.sx, top.sy, top.sz));
    // пересчитать видимость в этой колонке
    for (const sc of this.subchunks.values()) {
      if (sc.sx === sx && sc.sz === sz) { /* видимость обновится в update() */ }
    }
    return true;
  }

  dispose() {
    for (const sc of this.subchunks.values()) this._unload(sc);
    this.subchunks.clear();
  }
}