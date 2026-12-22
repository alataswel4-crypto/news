// scene.js — собирает сцену, физику, игрока и чанки
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Player } from './dvizhok.js';
import { ChunkManager } from './chunk.js';

// --- Сцена ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);

// --- Камера ---
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  2000
);

// --- Рендерер ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// --- Свет ---
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(200, 500, 100);
scene.add(dirLight);

// --- Физический мир ---
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -20, 0), // -20 для отзывчивости, как обсуждали
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;

// --- Игрок ---
const player = new Player(scene, camera, world, renderer);

// --- Чанки ---
const chunks = new ChunkManager(scene, world);

// --- Копание под игроком (по клику / тапу) ---
renderer.domElement.addEventListener('pointerdown', (e) => {
  // Не копаем, если это правая половина экрана и включён touch-режим
  // (там может быть поворот камеры)
  if (player.isTouch && e.clientX > window.innerWidth / 2) return;

  const p = player.body.position;
  chunks.digAt(p.x, p.z);
});

// --- Ресайз ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Игровой цикл ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.1);

  // 1. Ввод и физика игрока (до шага мира)
  player.update();

  // 2. Шаг физического мира
  world.step(1 / 60, dt, 3);

  // 3. Камера следует за игроком
  player.syncCamera();

  // 4. Загрузка / выгрузка чанков вокруг игрока
  chunks.update(player.body.position);

  // 5. Рендер
  renderer.render(scene, camera);
}

animate();

// Для отладки в консоли (можно убрать позже)
window.__game = { scene, camera, renderer, world, player, chunks };