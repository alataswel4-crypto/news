
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>Чанки</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; background: #0b0f14; }
  canvas { display: block; width: 100vw; height: 100vh; }
  #hud { position: fixed; top: 12px; left: 12px; color: #8fb7c9;
         font: 13px/1.5 monospace; z-index: 10; background: rgba(0,0,0,.45);
         padding: 8px 12px; border-radius: 6px; }
</style>
</head>
<body>
<div id="hud">подключи igrok.js и вызывай setCamera(x, z)</div>
<canvas id="scene"></canvas>

<script>
/* ============================================================
   Чанки. Движения камеры здесь НЕТ — оно в твоём igrok.js.
   Единственное, что чанкам нужно от камеры: её позиция (x, z)
   каждый кадр. Отдаёшь её одной функцией: setCamera(x, z).
   ============================================================ */

const CHUNK = 80;        // столб 80×80 м, высота 80 м
const SUB   = 8;         // 8 субчанков
const SUB_H = 10;        // по 10 м — границы кольцами
const R_CREATE = 2;      // создавать/удалять в радиусе 2
const R_HIDE   = 5;      // дальше 5 — прятать, не удаляя

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
let W, H;
function resize() { W = canvas.width  = window.innerWidth;
                    H = canvas.height = window.innerHeight; }
window.addEventListener('resize', resize);
resize();

const chunks = new Map();   // "cx,cz" -> { cx, cz, rings[], visible }

/* --- единственная точка входа для твоего igrok.js (см. конец файла) */
let camX = 0, camZ = 0;
function setCamera(x, z) { camX = x; camZ = z; }

const cellOf = (x, z) => ({
  cx: Math.floor(x / CHUNK),
  cz: Math.floor(z / CHUNK)
});
const gridDist = (ax, az, bx, bz) =>
  Math.max(Math.abs(ax - bx), Math.abs(az - bz));

function makeChunk(cx, cz) {
  const rings = [];
  for (let i = 0; i <= SUB; i++) rings.push({ y: i * SUB_H });
  return { cx, cz, rings, visible: true };
}

/* создать недостающие в радиусе 2, удалить дальше 2 */
function syncChunks() {
  const { cx: pcx, cz: pcz } = cellOf(camX, camZ);
  for (let dx = -R_CREATE; dx <= R_CREATE; dx++)
  for (let dz = -R_CREATE; dz <= R_CREATE; dz++) {
    if (gridDist(0, 0, dx, dz) > R_CREATE) continue;
    const cx = pcx + dx, cz = pcz + dz, key = cx + ',' + cz;
    if (!chunks.has(key)) chunks.set(key, makeChunk(cx, cz));
  }
  for (const [key, ch] of chunks) {
    if (gridDist(ch.cx, ch.cz, pcx, pcz) > R_CREATE) chunks.delete(key);
  }
}

/* дальше 5 — скрыть, не удаляя */
function updateVisibility() {
  const { cx: pcx, cz: pcz } = cellOf(camX, camZ);
  for (const ch of chunks.values())
    ch.visible = gridDist(ch.cx, ch.cz, pcx, pcz) <= R_HIDE;
}

function drawChunk(ch, cam) {
  if (!ch.visible) return;
  const wx = (ch.cx + 0.5) * CHUNK, wz = (ch.cz + 0.5) * CHUNK;
  const scale = 0.6;
  const sx = (wx - wz) * scale + W / 2 - cam.sx;
  const sy = (wx + wz) * (scale / 2) + H / 2 - cam.sy;
  const h = CHUNK * 0.55, half = CHUNK * scale / 2;

  ctx.strokeStyle = 'rgba(120,170,210,0.35)';
  ctx.lineWidth = 1;
  const edge = [
    [ sx - half, sy - half ], [ sx + half, sy - half ],
    [ sx + half, sy + half ], [ sx - half, sy + half ]
  ];
  for (const [ex, ey] of edge) {
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex, ey - h); ctx.stroke();
  }
  for (const ring of ch.rings) {
    const ry = sy - (ring.y / CHUNK) * h;
    ctx.beginPath();
    ctx.moveTo(sx - half, ry - half); ctx.lineTo(sx + half, ry - half);
    ctx.lineTo(sx + half, ry + half); ctx.lineTo(sx - half, ry + half);
    ctx.closePath(); ctx.stroke();
  }
}

const cameraFrom = (px, pz) => ({
  sx: (px - pz) * 0.6,
  sy: (px + pz) * (0.6 / 2) - 40
});

function drawHud() {
  const { cx, cz } = cellOf(camX, camZ);
  let visible = 0;
  for (const ch of chunks.values()) if (ch.visible) visible++;
  document.getElementById('hud').textContent =
    `камера ${camX.toFixed(1)} / ${camZ.toFixed(1)}  клетка ( ${cx},${cz})  ` +
    `чанков: ${chunks.size}  видно: ${visible}`;
}

function frame() {
  syncChunks();          // ← позиция берётся из setCamera, не из igrok.js
  updateVisibility();    // ← то же самое
  const cam = cameraFrom(camX, camZ);
  ctx.clearRect(0, 0, W, H);
  const { cx: pcx, cz: pcz } = cellOf(camX, camZ);
  const order = [...chunks.values()].sort((a, b) =>
    gridDist(b.cx, b.cz, pcx, pcz) - gridDist(a.cx, a.cz, pcx, pcz));
  for (const ch of order) drawChunk(ch, cam);
  drawHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
</body>
</html>