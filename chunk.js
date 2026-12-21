// === МОДУЛЬ ЧАНКОВ И СУБЧАНКОВ (chunks.js) ===
(function () {
  const scene = document.querySelector('a-scene');
  if (!scene) return;

  // ---------- Настройки ----------
  const CHUNK = 16;        // размер чанка по горизонтали, как в Minecraft
  const HEIGHT = 64;       // высота мира в блоках
  const SUB = 16;          // высота субчанка (секция 16x16x16)
  const SUBS_Y = HEIGHT / SUB;
  const RADIUS = 2;        // радиус прогрузки: квадрат 5x5 чанков вокруг игрока
  const BUDGET = 2;        // сколько чанков строим за одну проверку (плавная прогрузка)
  const CHECK_MS = 300;

  const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3;

  const BLOCK_COLORS = {
    1: [0.32, 0.72, 0.28], // трава
    2: [0.55, 0.38, 0.24], // земля
    3: [0.55, 0.55, 0.58]  // камень
  };

  // Материал один на весь мир, свет не нужен: затенение запечено в цвета граней
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // ---------- Шум ландшафта (детерминированный: чанк всегда генерируется одинаково) ----------
  function hash2(x, z) {
    let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function noise2(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    const xf = x - xi, zf = z - zi;
    const a = hash2(xi, zi), b = hash2(xi + 1, zi);
    const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
    const u = smooth(xf), v = smooth(zf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function terrainHeight(wx, wz) {
    const h = noise2(wx / 24, wz / 24) * 8 + noise2(wx / 8, wz / 8) * 2;
    return Math.min(HEIGHT - 1, Math.floor(2 + h));
  }

  // ---------- Хранилище чанков ----------
  // chunks["cx,cz"] = { data: Uint8Array|null, group: THREE.Group|null, built: bool }
  // data === null — чанк целиком из воздуха: ноль памяти под блоки
  const chunks = {};

  function genChunkData(cx, cz) {
    const data = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    let solid = 0;
    for (let x = 0; x < CHUNK; x++) {
      for (let z = 0; z < CHUNK; z++) {
        const h = terrainHeight(cx * CHUNK + x, cz * CHUNK + z);
        for (let y = 0; y <= h; y++) {
          data[x + z * CHUNK + y * CHUNK * CHUNK] =
            (y === h) ? GRASS : (y >= h - 3 ? DIRT : STONE);
          solid++;
        }
      }
    }
    return solid ? data : null; // пустой чанк — памяти не занимает
  }

  // Блок по мировым координатам. Данные соседних чанков создаются на ходу — это дёшево (16 КБ),
  // а вот меши соседям не строятся, пока чанк не попал в радиус
  function getBlock(wx, wy, wz) {
    if (wy < 0) return STONE;      // низ мира считаем сплошным
    if (wy >= HEIGHT) return AIR;
    const cx = Math.floor(wx / CHUNK), cz = Math.floor(wz / CHUNK);
    const ch = chunks[cx + ',' + cz];
    if (!ch || !ch.data) return AIR;
    const lx = wx - cx * CHUNK, lz = wz - cz * CHUNK;
    return ch.data[lx + lz * CHUNK + wy * CHUNK * CHUNK];
  }

  // ---------- Сборка меша одного субчанка (с отсечением скрытых граней) ----------
  const FACES = [
    { dir: [0, 1, 0],  shade: 1.0, kind: 'top',    corners: [[0,1,0],[1,1,0],[1,1,1],[0,1,1]] },
    { dir: [0, -1, 0], shade: 0.5, kind: 'bottom', corners: [[0,0,0],[0,0,1],[1,0,1],[1,0,0]] },
    { dir: [1, 0, 0],  shade: 0.7, kind: 'side',   corners: [[1,0,0],[1,0,1],[1,1,1],[1,1,0]] },
    { dir: [-1, 0, 0], shade: 0.7, kind: 'side',   corners: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]] },
    { dir: [0, 0, 1],  shade: 0.8, kind: 'side',   corners: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]] },
    { dir: [0, 0, -1], shade: 0.8, kind: 'side',   corners: [[0,0,0],[0,1,0],[1,1,0],[1,0,0]] }
  ];

  function faceColor(b, f) {
    if (b === GRASS) {
      if (f.kind === 'top') return BLOCK_COLORS[GRASS];
      return BLOCK_COLORS[DIRT]; // бока травяного блока — земляные, как в Minecraft
    }
    return BLOCK_COLORS[b];
  }

  function buildSubchunk(cx, cz, sy) {
    const ch = chunks[cx + ',' + cz];
    if (!ch || !ch.data) return null;

    const data = ch.data;
    const positions = [], colors = [];
    const y0 = sy * SUB, y1 = y0 + SUB;

    const nb = (x, y, z) => {
      if (y < 0) return STONE;
      if (y >= HEIGHT) return AIR;
      if (x >= 0 && x < CHUNK && z >= 0 && z < CHUNK) return data[x + z * CHUNK + y * CHUNK * CHUNK];
      return getBlock(cx * CHUNK + x, y, cz * CHUNK + z);
    };

    for (let y = y0; y < y1; y++) {
      for (let z = 0; z < CHUNK; z++) {
        for (let x = 0; x < CHUNK; x++) {
          const b = data[x + z * CHUNK + y * CHUNK * CHUNK];
          if (!b) continue;
          for (const f of FACES) {
            if (nb(x + f.dir[0], y + f.dir[1], z + f.dir[2])) continue; // сосед закрыт — грани нет
            const c = faceColor(b, f), s = f.shade;
            for (const k of f.corners) {
              positions.push(x + k[0], y + k[1], z + k[2]);
              colors.push(c[0] * s, c[1] * s, c[2] * s);
            }
          }
        }
      }
    }

    if (!positions.length) return null; // пустая секция — меша нет, памяти нет

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const idx = [];
    for (let q = 0; q < positions.length / 12; q++) {
      const o = q * 4;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    geo.setIndex(idx);

    const mesh = new THREE.Mesh(geo, material);
    mesh.userData.sy = sy;
    return mesh;
  }

  // ---------- Загрузка и выгрузка чанков ----------
  function loadChunk(cx, cz) {
    const key = cx + ',' + cz;
    let ch = chunks[key];
    if (ch && ch.built) return;

    if (!ch) ch = chunks[key] = { data: genChunkData(cx, cz), group: null, built: false };
    if (!ch.data) { ch.built = true; return; } // чанк из воздуха — мешей нет и не будет

    const group = new THREE.Group();
    group.position.set(cx * CHUNK, 0, cz * CHUNK);
    for (let sy = 0; sy < SUBS_Y; sy++) {
      const mesh = buildSubchunk(cx, cz, sy);
      if (mesh) group.add(mesh);
    }
    scene.object3D.add(group);
    ch.group = group;
    ch.built = true;
  }

  function unloadChunk(cx, cz) {
    const ch = chunks[cx + ',' + cz];
    if (!ch) return;
    if (ch.group) {
      ch.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      scene.object3D.remove(ch.group);
    }
    delete chunks[cx + ',' + cz];
  }

  // Пересборка одного субчанка (нужна при ломании/установке блоков)
  function rebuild(cx, cz, sy) {
    if (sy < 0 || sy >= SUBS_Y) return;
    const ch = chunks[cx + ',' + cz];
    if (!ch || !ch.group) return;
    for (let i = ch.group.children.length - 1; i >= 0; i--) {
      const m = ch.group.children[i];
      if (m.userData.sy === sy) {
        m.geometry.dispose();
        ch.group.remove(m);
      }
    }
    const mesh = buildSubchunk(cx, cz, sy);
    if (mesh) ch.group.add(mesh);
  }

  // ---------- Изменение блока (для будущей добычи ресурсов) ----------
  function setBlock(wx, wy, wz, type) {
    if (wy < 0 || wy >= HEIGHT) return;
    const cx = Math.floor(wx / CHUNK), cz = Math.floor(wz / CHUNK);
    const key = cx + ',' + cz;
    let ch = chunks[key];
    if (!ch) ch = chunks[key] = { data: genChunkData(cx, cz), group: null, built: false };
    if (!ch.data) {
      if (!type) return;
      ch.data = new Uint8Array(CHUNK * CHUNK * HEIGHT);
    }
    const lx = ((wx % CHUNK) + CHUNK) % CHUNK;
    const lz = ((wz % CHUNK) + CHUNK) % CHUNK;
    ch.data[lx + lz * CHUNK + wy * CHUNK * CHUNK] = type;

    const sy = Math.floor(wy / SUB);
    rebuild(cx, cz, sy);
    if (lx === 0) rebuild(cx - 1, cz, sy);
    if (lx === CHUNK - 1) rebuild(cx + 1, cz, sy);
    if (lz === 0) rebuild(cx, cz - 1, sy);
    if (lz === CHUNK - 1) rebuild(cx, cz + 1, sy);
    if (wy % SUB === 0) rebuild(cx, cz, sy - 1);
    if (wy % SUB === SUB - 1) rebuild(cx, cz, sy + 1);
  }

  // ---------- Основной цикл прогрузки ----------
  setInterval(() => {
    const cam = scene.camera;
    if (!cam) return;

    const pos = new THREE.Vector3();
    cam.getWorldPosition(pos);
    const ccx = Math.floor(pos.x / CHUNK);
    const ccz = Math.floor(pos.z / CHUNK);

    // Какие чанки нужны, сортируем по удалённости — ближние строятся первыми
    const need = [];
    for (let dx = -RADIUS; dx <= RADIUS; dx++) {
      for (let dz = -RADIUS; dz <= RADIUS; dz++) {
        const ch = chunks[(ccx + dx) + ',' + (ccz + dz)];
        if (!ch || !ch.built) need.push({ cx: ccx + dx, cz: ccz + dz, d: dx * dx + dz * dz });
      }
    }
    need.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(BUDGET, need.length); i++) loadChunk(need[i].cx, need[i].cz);

    // Выгрузка всего, что вышло за радиус
    for (const key of Object.keys(chunks)) {
      const p = key.split(',');
      if (Math.abs(+p[0] - ccx) > RADIUS || Math.abs(+p[1] - ccz) > RADIUS) {
        unloadChunk(+p[0], +p[1]);
      }
    }
  }, CHECK_MS);

  // ---------- API для остальной игры ----------
  window.Chunks = {
    getBlock,
    setBlock,
    groundHeight: terrainHeight,           // для физики прыжка: высота земли под ногами
    isLoaded: (cx, cz) => !!(chunks[cx + ',' + cz] && chunks[cx + ',' + cz].built)
  };
})();
