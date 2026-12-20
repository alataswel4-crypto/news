/* ===== ЧАНКИ ===== */
/* Чанк — столб 80×80, субчанк — секция 80×80×10. Пустые секции не хранятся.
   Рендер: 5 чанков, симуляция: 2. Ниже y=0 мира нет. */
const CHUNK = 80, SUB = 10, RENDER_DIST = 5, SIM_DIST = 2, WORLD_BOTTOM = 0;
const GEN_PER_FRAME = 2, BUILD_BUDGET_MS = 5;
const BLOCK = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3 };
const BLOCK_COLOR = { 1: 0x5fae3a, 2: 0x8a5a2b, 3: 0x7d7d7d };

const chunks = new Map(), key = (cx, cz) => cx + ',' + cz;
const FACES = [
    { d: [ 1, 0, 0], n: [ 1, 0, 0], c: [[1,1,0],[1,0,0],[1,1,1],[1,0,1]] },
    { d: [-1, 0, 0], n: [-1, 0, 0], c: [[0,1,1],[0,0,1],[0,1,0],[0,0,0]] },
    { d: [ 0, 1, 0], n: [ 0, 1, 0], c: [[0,1,1],[1,1,1],[0,1,0],[1,1,0]] },
    { d: [ 0,-1, 0], n: [ 0,-1, 0], c: [[0,0,0],[1,0,0],[0,0,1],[1,0,1]] },
    { d: [ 0, 0, 1], n: [ 0, 0, 1], c: [[1,1,1],[0,1,1],[1,0,1],[0,0,1]] },
    { d: [ 0, 0,-1], n: [ 0, 0,-1], c: [[0,1,0],[1,1,0],[0,0,0],[1,0,0]] }
];

function getBlock(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y < WORLD_BOTTOM) return BLOCK.AIR;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const ch = chunks.get(key(cx, cz));
    if (!ch) return BLOCK.AIR;
    const d = ch.subs.get(Math.floor(y / SUB));
    if (!d) return BLOCK.AIR;
    return d[(y % SUB) * CHUNK * CHUNK + (z - cz * CHUNK) * CHUNK + (x - cx * CHUNK)];
}
const solid = id => id !== BLOCK.AIR;

function inSim(x, z) {
    const p = window.Player.state.pos;
    const dx = Math.floor(x / CHUNK) - Math.floor(p.x / CHUNK);
    const dz = Math.floor(z / CHUNK) - Math.floor(p.z / CHUNK);
    return dx * dx + dz * dz <= SIM_DIST * SIM_DIST;
}
window.isSolid = (x, y, z) => y >= WORLD_BOTTOM && solid(getBlock(x, y, z)) && inSim(x, z);
window.getBlock = getBlock;

function setLocal(ch, lx, y, lz, id) {
    if (id === BLOCK.AIR) return;
    const cy = Math.floor(y / SUB);
    let d = ch.subs.get(cy);
    if (!d) { d = new Uint8Array(CHUNK * CHUNK * SUB); ch.subs.set(cy, d); }
    d[(y % SUB) * CHUNK * CHUNK + lz * CHUNK + lx] = id;
}

/* очередь сборки: fast — правки игрока (в начало), обычные — в конец */
const buildQ = [], inQ = new Set();
function pushBuild(cx, cz, cy, fast) {
    const ch = chunks.get(key(cx, cz));
    if (!ch || !ch.subs.has(cy)) return;
    const k = key(cx, cz) + ':' + cy;
    if (inQ.has(k)) return;
    inQ.add(k);
    if (fast) buildQ.unshift([cx, cz, cy, k]);
    else buildQ.push([cx, cz, cy, k]);
}

function buildMesh(ch, cy) {
    const d = ch.subs.get(cy);
    if (!d) return null;
    const bX = ch.cx * CHUNK, bY = cy * SUB, bZ = ch.cz * CHUNK;
    const pos = [], nor = [], col = [], idx = [];
    const nb = (wx, wy, wz) => {
        if (wy < WORLD_BOTTOM) return true; /* ниже дна грань не рисуем */
        const lx = wx - bX, ly = wy - bY, lz = wz - bZ;
        if (lx < 0 || lx >= CHUNK || lz < 0 || lz >= CHUNK || ly < 0 || ly >= SUB)
            return solid(getBlock(wx, wy, wz));
        return solid(d[ly * CHUNK * CHUNK + lz * CHUNK + lx]);
    };
    for (let y = 0; y < SUB; y++)
    for (let lz = 0; lz < CHUNK; lz++)
    for (let lx = 0; lx < CHUNK; lx++) {
        const id = d[y * CHUNK * CHUNK + lz * CHUNK + lx];
        if (!id) continue;
        const c = BLOCK_COLOR[id] || 0x888888;
        const r = (c >> 16 & 255) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255;
        for (const f of FACES) {
            if (nb(bX + lx + f.d[0], bY + y + f.d[1], bZ + lz + f.d[2])) continue;
            const s = pos.length / 3;
            for (const p of f.c) {
                pos.push(bX + lx + p[0], bY + y + p[1], bZ + lz + p[2]);
                nor.push(f.n[0], f.n[1], f.n[2]);
                col.push(r, g, b);
            }
            idx.push(s, s + 1, s + 2, s + 2, s + 1, s + 3);
        }
    }
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    return new THREE.Mesh(geo, window.BlockMaterial);
}

function rebuild(cx, cz, cy) {
    const ch = chunks.get(key(cx, cz));
    if (!ch) return;
    const old = ch.meshes.get(cy);
    if (old) { scene.remove(old); old.geometry.dispose(); ch.meshes.delete(cy); }
    if (!ch.subs.has(cy)) return;
    const m = buildMesh(ch, cy);
    if (m) { scene.add(m); ch.meshes.set(cy, m); }
}

function generateChunk(cx, cz) {
    const ch = { cx, cz, subs: new Map(), meshes: new Map() };
    chunks.set(key(cx, cz), ch);
    if (typeof window.ChunkGen === 'function') {
        window.ChunkGen(cx, cz, (lx, y, lz, id) => { if (y >= WORLD_BOTTOM) setLocal(ch, lx, y, lz, id); });
    } else {
        for (let lx = 0; lx < CHUNK; lx++)
            for (let lz = 0; lz < CHUNK; lz++)
                setLocal(ch, lx, 0, lz, BLOCK.GRASS);
    }
    for (const cy of ch.subs.keys()) pushBuild(cx, cz, cy, false);
    /* соседи перестраивают уровни — убираем швы на стыках */
    for (const [nx, nz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const n = chunks.get(key(cx + nx, cz + nz));
        if (n) for (const cy of n.subs.keys()) pushBuild(cx + nx, cz + nz, cy, false);
    }
}

function updateChunks() {
    const p = window.Player.state.pos;
    const pcx = Math.floor(p.x / CHUNK), pcz = Math.floor(p.z / CHUNK);
    const genQ = [];
    for (let dx = -RENDER_DIST; dx <= RENDER_DIST; dx++)
    for (let dz = -RENDER_DIST; dz <= RENDER_DIST; dz++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > (RENDER_DIST + 0.5) ** 2) continue;
        if (!chunks.has(key(pcx + dx, pcz + dz))) genQ.push([d2, pcx + dx, pcz + dz]);
    }
    genQ.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < GEN_PER_FRAME && i < genQ.length; i++) generateChunk(genQ[i][1], genQ[i][2]);
    const lim = (RENDER_DIST + 1.5) ** 2;
    for (const [k, c] of chunks) {
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (dx * dx + dz * dz > lim) {
            for (const m of c.meshes.values()) { scene.remove(m); m.geometry.dispose(); }
            chunks.delete(k);
        }
    }
}

window.setBlock = function (x, y, z, id) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y < WORLD_BOTTOM) return;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const ch = chunks.get(key(cx, cz));
    if (!ch) return;
    const cy = Math.floor(y / SUB), lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    if (id === BLOCK.AIR) {
        const d = ch.subs.get(cy);
        if (!d) return;
        d[(y % SUB) * CHUNK * CHUNK + lz * CHUNK + lx] = BLOCK.AIR;
        let empty = true;
        for (let i = 0; i < d.length; i++) if (d[i]) { empty = false; break; }
        if (empty) ch.subs.delete(cy);
    } else setLocal(ch, lx, y, lz, id);
    pushBuild(cx, cz, cy, true);
    if (lx === 0)          pushBuild(cx - 1, cz, cy, true);
    if (lx === CHUNK - 1)  pushBuild(cx + 1, cz, cy, true);
    if (lz === 0)          pushBuild(cx, cz - 1, cy, true);
    if (lz === CHUNK - 1)  pushBuild(cx, cz + 1, cy, true);
    if (y % SUB === 0)     pushBuild(cx, cz, cy - 1, true);
    if (y % SUB === SUB - 1) pushBuild(cx, cz, cy + 1, true);
};

window.Chunks = { CHUNK, SUB, RENDER_DIST, SIM_DIST, WORLD_BOTTOM, BLOCK, chunks, setBlock: window.setBlock };

/* ---------- игровой цикл ---------- */
let lastT = 0;
function tick(t) {
    requestAnimationFrame(tick);
    const dt = Math.min((t - lastT) / 1000, 0.05);
    lastT = t;
    window.Player.update(dt);
    updateChunks();
    /* правки игрока — сразу, остальное — не дольше 5 мс за кадр */
    const t0 = performance.now();
    while (buildQ.length) {
        const [cx, cz, cy, k] = buildQ.shift();
        inQ.delete(k);
        rebuild(cx, cz, cy);
        if (performance.now() - t0 > BUILD_BUDGET_MS) break;
    }
    window.render();
}
requestAnimationFrame(tick);
