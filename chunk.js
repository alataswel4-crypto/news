// === МОДУЛЬ ЧАНКОВ И СУБЧАНКОВ (chunks.js) ===
(function () {
  const scene = document.querySelector('a-scene');
  if (!scene) return;

  // ---------- Настройки (можно менять через Chunks.configure) ----------
  const settings = {
    CHUNK: 16,      // размер чанка по горизонтали
    HEIGHT: 5000,   // высота мира: от 0 до 5000 блоков
    SUB: 16,        // высота субчанка (секция)
    RADIUS: 2,      // радиус прогрузки: квадрат 5x5 чанков вокруг игрока
    BUDGET: 2,      // сколько чанков строится за одну проверку (плавная прогрузка)
    CHECK_MS: 300,  // период проверки
    // Колбэк содержимого субчанка. Верни THREE.Mesh — он попадёт в сцену,
    // верни null — секция пустая и памяти не занимает.
    // Пример: generate(cx, cz, sy) { ... свой код ... return mesh или null; }
    generate: null
  };

  // chunks["cx,cz"] = { group: THREE.Group|null, built: bool }
  const chunks = {};

  function configure(patch) {
    Object.assign(settings, patch);
  }

  // ---------- Загрузка чанка ----------
  function loadChunk(cx, cz) {
    const key = cx + ',' + cz;
    if (chunks[key] && chunks[key].built) return;

    const SUBS_Y = Math.ceil(settings.HEIGHT / settings.SUB);
    let hasContent = false;
    const group = new THREE.Group();
    group.position.set(cx * settings.CHUNK, 0, cz * settings.CHUNK);

    for (let sy = 0; sy < SUBS_Y; sy++) {
      if (!settings.generate) break;
      const mesh = settings.generate(cx, cz, sy);
      if (mesh) { group.add(mesh); hasContent = true; }
    }

    if (hasContent) scene.object3D.add(group);

    chunks[key] = { group: hasContent ? group : null, built: true };
  }

  // ---------- Выгрузка чанка (с освобождением памяти) ----------
  function unloadChunk(cx, cz) {
    const ch = chunks[cx + ',' + cz];
    if (!ch) return;
    if (ch.group) {
      ch.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      scene.object3D.remove(ch.group);
    }
    delete chunks[cx + ',' + cz];
  }

  function unloadAll() {
    for (const key of Object.keys(chunks)) {
      const p = key.split(',');
      unloadChunk(+p[0], +p[1]);
    }
  }

  // Пересобрать один субчанк (например, после изменения содержимого)
  function rebuild(cx, cz, sy) {
    const SUBS_Y = Math.ceil(settings.HEIGHT / settings.SUB);
    if (sy < 0 || sy >= SUBS_Y) return;
    const ch = chunks[cx + ',' + cz];
    if (!ch) return;

    if (ch.group) {
      for (let i = ch.group.children.length - 1; i >= 0; i--) {
        const m = ch.group.children[i];
        if (m.userData.sy === sy) {
          if (m.geometry) m.geometry.dispose();
          ch.group.remove(m);
        }
      }
    }
    if (!settings.generate) return;
    const mesh = settings.generate(cx, cz, sy);
    if (mesh) {
      mesh.userData.sy = sy;
      if (!ch.group) {
        ch.group = new THREE.Group();
        ch.group.position.set(cx * settings.CHUNK, 0, cz * settings.CHUNK);
        scene.object3D.add(ch.group);
      }
      ch.group.add(mesh);
    }
  }

  // ---------- Основной цикл прогрузки ----------
  setInterval(() => {
    const cam = scene.camera;
    if (!cam) return;

    const pos = new THREE.Vector3();
    cam.getWorldPosition(pos);
    const ccx = Math.floor(pos.x / settings.CHUNK);
    const ccz = Math.floor(pos.z / settings.CHUNK);
    const R = settings.RADIUS;

    // Недостающие чанки, ближние первыми
    const need = [];
    for (let dx = -R; dx <= R; dx++) {
      for (let dz = -R; dz <= R; dz++) {
        const ch = chunks[(ccx + dx) + ',' + (ccz + dz)];
        if (!ch || !ch.built) need.push({ cx: ccx + dx, cz: ccz + dz, d: dx * dx + dz * dz });
      }
    }
    need.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(settings.BUDGET, need.length); i++) {
      loadChunk(need[i].cx, need[i].cz);
    }

    // Выгрузка всего, что вышло за радиус
    for (const key of Object.keys(chunks)) {
      const p = key.split(',');
      if (Math.abs(+p[0] - ccx) > R || Math.abs(+p[1] - ccz) > R) {
        unloadChunk(+p[0], +p[1]);
      }
    }
  }, settings.CHECK_MS);

  // ---------- API ----------
  window.Chunks = {
    configure,   // Chunks.configure({ RADIUS: 3, generate: myFunc })
    rebuild,     // Chunks.rebuild(cx, cz, sy) — пересобрать субчанк
    unloadAll,   // Chunks.unloadAll()
    isLoaded: (cx, cz) => !!(chunks[cx + ',' + cz] && chunks[cx + ',' + cz].built)
  };
})();
