// === ЗЕМЛЯ: невидимые физические кубики + коричневая ткань (zemla.js) ===
(function () {
  const scene = document.querySelector('a-scene');
  if (!scene) return;
  if (!window.Chunks) { console.error('zemla.js: сначала подключи chunk.js'); return; }

  // ---------- Настройки ----------
  const CPB = 80;        // кубиков в одном блоке: 1 кубик = 1/80 блока
  const FILL_TOP = 500;  // заполнение вплотную до высоты 500 блоков
  const OVER_MIN = 1;    // превышение сверху: от 1 блока
  const OVER_MAX = 6;    // до 6 блоков
  const GRAVITY = 9.8;   // ускорение падения кубиков
  const CUBE = 1 / CPB;  // размер кубика в блоках (метрах)
  const CH = 16;         // размер чанка (как в chunk.js)

  const FABRIC = [0.45, 0.30, 0.18]; // коричневая ткань
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // ---------- Детерминированный шум ----------
  function hash2(x, z) {
    let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  // Верх колонны в кубиках. Всегда одинаковый для одних и тех же координат
  function columnTopCubes(wx, wz) {
    const over = OVER_MIN + Math.floor(hash2(wx, wz) * (OVER_MAX - OVER_MIN + 1)); // 1..6 блоков
    return Math.round((FILL_TOP + over) * CPB);
  }

  // ---------- Данные ----------
  // cols["cx,cz"] = Int32Array(256) — сколько кубиков стоит в каждой колонне
  const cols = {};
  function getCols(cx, cz) {
    const key = cx + ',' + cz;
    let a = cols[key];
    if (!a) {
      a = new Int32Array(CH * CH);
      for (let x = 0; x < CH; x++)
        for (let z = 0; z < CH; z++)
          a[x + z * CH] = columnTopCubes(cx * CH + x, cz * CH + z);
      cols[key] = a;
    }
    return a;
  }

  // Падающие колонны: "cx,cz#i" -> { cur (м), vy (м/с), target (м) }
  const anims = new Map();
  function topCurM(cx, cz, i) {
    const s = anims.get(cx + ',' + cz + '#' + i);
    return s ? s.cur : getCols(cx, cz)[i] * CUBE;
  }

  // ---------- Меш ткани: верх + стенки на перепадах ----------
  function buildMesh(cx, cz) {
    const P = [], C = [];
    const quad = (v0, v1, v2, v3, shade) => {
      for (const v of [v0, v1, v2, v3]) {
        P.push(v[0], v[1], v[2]);
        C.push(FABRIC[0] * shade, FABRIC[1] * shade, FABRIC[2] * shade);
      }
    };
    const top = (x, z) => {
      let ncx = cx, ncz = cz;
      if (x < 0) { ncx--; x += CH; } else if (x >= CH) { ncx++; x -= CH; }
      if (z < 0) { ncz--; z += CH; } else if (z >= CH) { ncz++; z -= CH; }
      return topCurM(ncx, ncz, x + z * CH);
    };

    for (let x = 0; x < CH; x++) {
      for (let z = 0; z < CH; z++) {
        const h = top(x, z);
        quad([x, h, z], [x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], 1.0);
        const hx = top(x + 1, z), hxm = top(x - 1, z);
        const hz = top(x, z + 1), hzm = top(x, z - 1);
        if (hx  < h) quad([x + 1, hx,  z], [x + 1, hx,  z + 1], [x + 1, h, z + 1], [x + 1, h, z], 0.8);
        if (hxm < h) quad([x, hxm, z], [x, h, z], [x, h, z + 1], [x, hxm, z + 1], 0.8);
        if (hz  < h) quad([x, hz,  z + 1], [x + 1, hz,  z + 1], [x + 1, h, z + 1], [x, h, z + 1], 0.7);
        if (hzm < h) quad([x, h, z], [x + 1, h, z], [x + 1, hzm, z], [x, hzm, z], 0.7);
      }
    }

    if (!P.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const idx = [];
    for (let q = 0; q < P.length / 12; q++) {
      const o = q * 4;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, material);
    mesh.userData.sy = 0;
    return mesh;
  }

  // Весь рельеф живёт в нулевой секции: высоту чанков ограничиваем 16,
  // чтобы chunk.js не делал 312 пустых вызовов generate на каждый чанк
  Chunks.configure({
    HEIGHT: CH,
    SUB: CH,
    generate: function (cx, cz, sy) {
      if (sy !== 0) return null;
      return buildMesh(cx, cz);
    }
  });

  // ---------- Падение кубиков ----------
  let last = performance.now();
  function tickAnim(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (anims.size) {
      const dirty = new Set(), done = [];
      anims.forEach((s, k) => {
        s.vy -= GRAVITY * dt;
        s.cur += s.vy * dt;
        if (s.cur <= s.target) { s.cur = s.target; done.push(k); }
        const p = k.split(/[,#]/);
        dirty.add(p[0] + ',' + p[1]);
      });
      done.forEach(k => anims.delete(k));
      dirty.forEach(key => {
        const p = key.split(',');
        Chunks.rebuild(+p[0], +p[1], 0);
      });
    }
    requestAnimationFrame(tickAnim);
  }
  requestAnimationFrame(tickAnim);

  // ---------- API ----------
  // Высота пола в точке. Координаты обязательно округляются вниз,
  // иначе дробный x/z дают NaN
  function floorY(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const cx = Math.floor(ix / CH), cz = Math.floor(iz / CH);
    const i = (ix - cx * CH) + (iz - cz * CH) * CH;
    return topCurM(cx, cz, i);
  }

  // Снять кубики с колонны на уровне wy и выше.
  // Новая высота сразу пишется в данные — яма не «отрастает» обратно
  function dig(wx, wy, wz) {
    const ix = Math.floor(wx), iz = Math.floor(wz);
    const cx = Math.floor(ix / CH), cz = Math.floor(iz / CH);
    const a = getCols(cx, cz);
    const i = (ix - cx * CH) + (iz - cz * CH) * CH;
    const targetCubes = Math.max(0, Math.floor(wy / CUBE));
    const cur = topCurM(cx, cz, i);
    if (targetCubes * CUBE >= cur) return false;
    a[i] = targetCubes;
    anims.set(cx + ',' + cz + '#' + i, { cur: cur, vy: 0, target: targetCubes * CUBE });
    return true;
  }

  window.Kubiki = {
    floorY,
    dig,
    CUBE,
    FILL_TOP,
    stats: () => ({ chunks: Object.keys(cols).length, falling: anims.size })
  };
})();
