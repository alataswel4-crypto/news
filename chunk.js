// chunk.js — менеджер чанков/субчанков
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  SUBCHUNK_WIDTH, SUBCHUNK_HEIGHT, EARTH_SUBCHUNKS,
  isEarthSubchunk, createEarthMesh, createEarthBody, subchunkCenter
} from './zemla.js';

export function key(sx, sy, sz) { return `${sx},${sy},${sz}`; }

export class ChunkManager {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.world = physicsWorld;
    this.subchunks = new Map();   // key -> { sx, sy, sz, mesh, body }
    this.dugKeys = new Set();     // выкопанные субчанки (переживают выгрузку)
    this.radiusChunks = 1;        // ±1 чанк по XZ
    this._lastPlayerCell = null;  // кэш последней позиции игрока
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
    // если игрок не сменил субчанк — ничего не делаем (экономия)
    const cell = `${Math.floor(playerPos.x / SUBCHUNK_WIDTH)},${Math.floor(playerPos.z / SUBCHUNK_WIDTH)}`;
    if (cell === this._lastPlayerCell) return;
    this._lastPlayerCell = cell;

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
    // обновить видимость
    this._refreshVisibility(desired);
  }

  _load(sx, sy, sz, k) {
    const mesh = createEarthMesh(sx, sy, sz);
    this.scene.add(mesh);
    const body = createEarthBody(sx, sy, sz);
    this.world.addBody(body);
    this.subchunks.set(k, { sx, sy, sz, mesh, body });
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

    // найти верхний невыкопанный субчанк в этой колонке
    let top = null;
    for (const sc of this.subchunks.values()) {
      if (sc.sx === sx && sc.sz === sz && !this.dugKeys.has(key(sc.sx, sc.sy, sc.sz))) {
        if (!top || sc.sy > top.sy) top = sc;
      }
    }
    if (!top) return false;

    const k = key(top.sx, top.sy, top.sz);
    this.dugKeys.add(k);
    this._unload(top);
    this.subchunks.delete(k);

    // обновить видимость в этой колонке: теперь видимым станет следующий сверху
    let newTop = null;
    for (const sc of this.subchunks.values()) {
      if (sc.sx === sx && sc.sz === sz && !this.dugKeys.has(key(sc.sx, sc.sy, sc.sz))) {
        if (!newTop || sc.sy > newTop.sy) newTop = sc;
      }
    }
    for (const sc of this.subchunks.values()) {
      if (sc.sx === sx && sc.sz === sz) {
        sc.mesh.visible = (newTop === sc);
      }
    }
    return true;
  }

  dispose() {
    for (const sc of this.subchunks.values()) this._unload(sc);
    this.subchunks.clear();
  }
}