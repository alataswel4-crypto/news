/* ===== МИР ===== */
/* Кубики: невидимые, но с физикой. Полотно — всегда на верхнем кубике каждого столба.
   Объём мира до 400 м.е. заполнен вплотную, холмы поднимаются до 403. */
(function () {
    const C = window.Chunks;
    const CHUNK = C.CHUNK, SUB = C.SUB, BLOCK = C.BLOCK, WORLD_BOTTOM = C.WORLD_BOTTOM;
    const TOP_BASE = 400, TOP_MAX = 403;

    /* --- высота поверхности: плавные холмы от 400 до 403 --- */
    function surfaceH(cx, cz, lx, lz) {
        const wx = cx * CHUNK + lx, wz = cz * CHUNK + lz;
        const n = Math.sin(wx * 0.07) * Math.cos(wz * 0.05)
                + Math.sin((wx + wz) * 0.031) * 0.7
                + Math.sin(wx * 0.013 - wz * 0.017) * 0.5;
        const t = Math.max(0, Math.min(1, (n + 2.2) / 4.4));
        return TOP_BASE + Math.round(t * (TOP_MAX - TOP_BASE));
    }

    /* --- генерация чанка: столбы кубиков от 0 до h-1, полотно на верхнем --- */
    window.ChunkGen = function (cx, cz, set) {
        const ch = C.chunks.get(cx + ',' + cz);
        if (!ch) return;
        const h = new Int16Array(CHUNK * CHUNK);
        for (let lz = 0; lz < CHUNK; lz++)
            for (let lx = 0; lx < CHUNK; lx++)
                h[lz * CHUNK + lx] = surfaceH(cx, cz, lx, lz);
        const maxCy = Math.floor((TOP_MAX - 1) / SUB);
        for (let cy = 0; cy <= maxCy; cy++) {
            const d = new Uint8Array(CHUNK * CHUNK * SUB);
            for (let sy = 0; sy < SUB; sy++) {
                const y = cy * SUB + sy, rowBase = sy * CHUNK * CHUNK;
                for (let lz = 0; lz < CHUNK; lz++)
                    for (let lx = 0; lx < CHUNK; lx++)
                        if (h[lz * CHUNK + lx] > y) d[rowBase + lz * CHUNK + lx] = BLOCK.STONE;
            }
            ch.subs.set(cy, d);
        }
        /* полотно: высота верхней грани верхнего кубика каждого столба */
        ch.canvasTop = Int16Array.from(h);
    };

    /* --- полотно: запрос высоты в любой точке (для рендера потом) --- */
    window.Canvas = {
        topAt(x, z) {
            const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
            const ch = C.chunks.get(cx + ',' + cz);
            if (!ch || !ch.canvasTop) return -1;
            return ch.canvasTop[(Math.floor(z) - cz * CHUNK) * CHUNK + (Math.floor(x) - cx * CHUNK)];
        }
    };

    /* --- падение кубиков --- */
    const rawSet = window.setBlock;
    const fallQ = [], inQ = new Set();
    const fkey = (x, y, z) => x + ',' + y + ',' + z;
    function scheduleFall(x, y, z) {
        const k = fkey(x, y, z);
        if (!inQ.has(k)) { inQ.add(k); fallQ.push([x, y, z]); }
    }
    function moveCube(x, y, z, ny) {
        const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
        const ch = C.chunks.get(cx + ',' + cz);
        if (!ch) return;
        const sx = x - cx * CHUNK, sz = z - cz * CHUNK;
        const idx = yy => (yy % SUB) * CHUNK * CHUNK + sz * CHUNK + sx;
        const dUp = ch.subs.get(Math.floor(y / SUB));
        if (dUp) dUp[idx(y)] = BLOCK.AIR;
        const dDn = ch.subs.get(Math.floor(ny / SUB));
        if (dDn) dDn[idx(ny)] = BLOCK.STONE;
    }
    function refreshColumnTop(x, z) {
        const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
        const ch = C.chunks.get(cx + ',' + cz);
        if (!ch || !ch.canvasTop) return;
        const sx = x - cx * CHUNK, sz = z - cz * CHUNK;
        let top = -1;
        for (let y = TOP_MAX; y >= WORLD_BOTTOM; y--)
            if (window.getBlock(x, y, z) !== BLOCK.AIR) { top = y + 1; break; }
        ch.canvasTop[sz * CHUNK + sx] = top;
    }
    function processFalls() {
        while (fallQ.length) {
            const [x, y, z] = fallQ.shift();
            inQ.delete(fkey(x, y, z));
            if (y <= WORLD_BOTTOM) continue;                    /* ниже нуля не падаем */
            if (window.getBlock(x, y, z) === BLOCK.AIR) continue;
            if (window.getBlock(x, y - 1, z) !== BLOCK.AIR) continue; /* внизу опора — стоит */
            let ny = y;
            while (ny > WORLD_BOTTOM && window.getBlock(x, ny - 1, z) === BLOCK.AIR) ny--;
            moveCube(x, y, z, ny);
            refreshColumnTop(x, z);
            scheduleFall(x, y + 1, z);                          /* кубик сверху мог остаться без опоры */
        }
    }
    /* обёртка: любая правка блока обновляет полотно и проверяет падение */
    window.setBlock = function (x, y, z, id) {
        x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
        rawSet(x, y, z, id);
        refreshColumnTop(x, z);
        if (id === BLOCK.AIR) scheduleFall(x, y + 1, z); /* убрали опору — верхний кубик падает */
        else scheduleFall(x, y, z);                      /* положенный в воздух кубик тоже упадёт */
        processFalls();
    };

    /* --- спавн: ставим игрока в воздух над полотном, где точно нет кубиков --- */
    function trySpawn() {
        if (!C.chunks.get('0,0')) return false;
        const top = window.Canvas.topAt(0.5, 0.5);
        if (top < 0) return false;
        const p = window.Player.state;
        p.pos.x = 0.5; p.pos.z = 0.5;
        p.pos.y = top + window.Player.constants.height + 0.01; /* глаза над поверхностью */
        p.vel.x = 0; p.vel.y = 0; p.vel.z = 0;
        return true;
    }
    const iv = setInterval(() => { if (trySpawn()) clearInterval(iv); }, 100);
})();
