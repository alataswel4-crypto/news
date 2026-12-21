<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Чанки</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; }
  canvas { display: block; }
</style>
</head>
<body>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
// ===== Параметры =====
const CHUNK_SIZE = 80;    // чанк — столб 80×80×80 м.е.
const SUBCHUNK = 10;      // субчанк — 80×80×10 м.е. (вертикальное деление)
const LOAD_RADIUS = 2;    // загрузка чанков — 2 чанка по радиусу
const RENDER_RADIUS = 5;  // отображение чанков — 5 чанков по радиусу

// ===== Сцена =====
// фон не задаём — всё без цвета пока
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 10000);
camera.position.set(0, 40, 160);
camera.lookAt(0, 40, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// ===== Точка (привязана к камере) =====
const point = new THREE.Mesh(
  new THREE.SphereGeometry(0.5, 8, 8),
  new THREE.MeshBasicMaterial()
);
scene.add(point);

// ===== Чанки =====
const chunks = new Map(); // ключ "cx,cz" -> меш

// геометрия чанка: столб 80×80×80 с кольцами на границах субчанков (каждые 10 м.е.)
function buildChunkGeometry(cx, cz) {
  const x0 = cx * CHUNK_SIZE, z0 = cz * CHUNK_SIZE;
  const x1 = x0 + CHUNK_SIZE, z1 = z0 + CHUNK_SIZE;
  const pos = [];
  const seg = (ax, ay, az, bx, by, bz) => pos.push(ax, ay, az, bx, by, bz);

  // вертикальные рёбра столба
  seg(x0, 0, z0, x0, CHUNK_SIZE, z0);
  seg(x1, 0, z0, x1, CHUNK_SIZE, z0);
  seg(x0, 0, z1, x0, CHUNK_SIZE, z1);
  seg(x1, 0, z1, x1, CHUNK_SIZE, z1);

  // горизонтальные кольца — границы субчанков
  for (let y = 0; y <= CHUNK_SIZE; y += SUBCHUNK) {
    seg(x0, y, z0, x1, y, z0);
    seg(x1, y, z0, x1, y, z1);
    seg(x1, y, z1, x0, y, z1);
    seg(x0, y, z1, x0, y, z0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return geo;
}

function loadChunk(cx, cz) {
  const key = cx + ',' + cz;
  if (chunks.has(key)) return;
  const mesh = new THREE.LineSegments(buildChunkGeometry(cx, cz), new THREE.LineBasicMaterial());
  scene.add(mesh);
  chunks.set(key, mesh);
}

function unloadChunk(key) {
  const mesh = chunks.get(key);
  if (!mesh) return;
  scene.remove(mesh);
  mesh.geometry.dispose();
  mesh.material.dispose();
  chunks.delete(key);
}

// ===== Чанки двигаются вместе с точкой =====
function updateChunks() {
  const pcx = Math.floor(point.position.x / CHUNK_SIZE);
  const pcz = Math.floor(point.position.z / CHUNK_SIZE);

  // загрузка: радиус 2
  for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
    for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) {
      if (dx * dx + dz * dz <= LOAD_RADIUS * LOAD_RADIUS) {
        loadChunk(pcx + dx, pcz + dz);
      }
    }
  }

  // выгрузка за пределами радиуса загрузки, отображение — по радиусу 5
  for (const [key, mesh] of chunks) {
    const sep = key.indexOf(',');
    const dx = +key.slice(0, sep) - pcx;
    const dz = +key.slice(sep + 1) - pcz;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > LOAD_RADIUS) unloadChunk(key);
    mesh.visible = dist <= RENDER_RADIUS;
  }
}

// ===== Цикл =====
function animate() {
  requestAnimationFrame(animate);
  // точка там, где камера
  point.position.copy(camera.position);
  updateChunks();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
</script>

<!-- Движение игрока из твоего файла igrok.js -->
<script src="https://cdn.jsdelivr.net/gh/alataswel4-crypto/news@main/igrok.js"></script>
</body>
</html>
