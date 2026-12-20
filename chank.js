/* ===== ЧАНКИ ===== */
/* Чанк — столб 80×80, субчанк — секция 80×80×10. Пустые секции не хранятся.
   Рендер: 5 чанков, симуляция: 2. Ниже y=0 мира нет. */
const CHUNK = 80, SUB = 10, RENDER_DIST = 5, SIM_DIST = 2, WORLD_BOTTOM = 0;
const GEN_PER_FRAME = 2;
const BLOCK = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3 };

const chunks = new Map();
const key = (cx, cz) => cx + ',' + cz;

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

/* физика есть только в зоне симуляции (2 чанка от игрока) */
function inSim(x, z) {
    const p = window.Player.state.pos;
    const dx = Math.floor(x / CHUNK) - Math.floor(p.x / CHUNK);
    const dz = Math.floor(z / CHUNK) - Math.floor(p.z / CHUNK);
    return dx * dx + dz * dz <= SIM_DIST * SIM_DIST;
}
window.isSolid = (x, y, z) => y >= WORLD_BOTTOM && getBlock(x, y, z) !== BLOCK.AIR && inSim(x, z);
window.getBlock = getBlock;

function setLocal(ch, lx, y, lz, id) {
    if (id === BLOCK.AIR) return;
    const cy = Math.floor(y / SUB);
    let d = ch.subs.get(cy);
    if (!d) { d = new Uint8Array(CHUNK * CHUNK * SUB); ch.subs.set(cy, d); }
    d[(y % SUB) * CHUNK * CHUNK + lz * CHUNK + lx] = id;
}

/* генерация: свой генератор через window.ChunkGen(cx, cz, setLocal) */
function generateChunk(cx, cz) {
    const ch = { cx, cz, subs: new Map() };
    chunks.set(key(cx, cz), ch);
    if (typeof window.ChunkGen === 'function') {
        window.ChunkGen(cx, cz, (lx, y, lz, id) => {
            if (y >= WORLD_BOTTOM) setLocal(ch, lx, y, lz, id);
        });
    }
    /* без своего генератора чанк пустой — блоки добавим позже */
}

/* загрузка ближайших чанков вокруг игрока, порциями по 2 */
function updateChunks() {
    const p = window.Player.state.pos;
    const pcx = Math.floor(p.x / CHUNK), pcz = Math.floor(p.z / CHUNK);
    const q = [];
    for (let dx = -RENDER_DIST; dx <= RENDER_DIST; dx++)
    for (let dz = -RENDER_DIST; dz <= RENDER_DIST; dz++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > (RENDER_DIST + 0.5) ** 2) continue;
        if (!chunks.has(key(pcx + dx, pcz + dz))) q.push([d2, pcx + dx, pcz + dz]);
    }
    q.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < GEN_PER_FRAME && i < q.length; i++) generateChunk(q[i][1], q[i][2]);
}

/* выгрузка далёких чанков */
function unloadFar() {
    const p = window.Player.state.pos;
    const pcx = Math.floor(p.x / CHUNK), pcz = Math.floor(p.z / CHUNK);
    const lim = (RENDER_DIST + 1.5) ** 2;
    for (const [k, c] of chunks) {
        const dx = c.cx - pcx, dz = c.cz - pcz;
        if (dx * dx + dz * dz > lim) chunks.delete(k);
    }
}

/* правка блока: перестраивать меш пока некому — меняем только данные */
window.setBlock = function (x, y, z, id) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y < WORLD_BOTTOM) return;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const ch = chunks.get(key(cx, cz));
    if (!ch) return;
    if (id === BLOCK.AIR) {
        const d = ch.subs.get(Math.floor(y / SUB));
        if (!d) return;
        const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
        d[(y % SUB) * CHUNK * CHUNK + lz * CHUNK + lx] = BLOCK.AIR;
        let empty = true;
        for (let i = 0; i < d.length; i++) if (d[i]) { empty = false; break; }
        if (empty) ch.subs.delete(Math.floor(y / SUB));
    } else {
        setLocal(ch, x - cx * CHUNK, y, z - cz * CHUNK, id);
    }
};

/* setBlock в Chunks идёт через window.setBlock — чтобы обёртка zemla.js
   (полотно + падение кубиков) срабатывала при любой правке */
window.Chunks = { CHUNK, SUB, RENDER_DIST, SIM_DIST, WORLD_BOTTOM, BLOCK, chunks, updateChunks, unloadFar, setBlock: (x, y, z, id) => window.setBlock(x, y, z, id) };
