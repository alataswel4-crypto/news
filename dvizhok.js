// === ДВИЖОК: управление игроком (dvizhok.js) ===
// Подключать ПОСЛЕДНИМ: ему нужен готовый Kubiki из zemla.js
(function () {
  const scene = document.querySelector('a-scene');
  if (!scene) return;

  // ---------- Настройки ----------
  const SPEED = 5;       // скорость ходьбы, м/с
  const JUMP_V = 4.5;    // начальная скорость прыжка
  const GRAVITY = 12;    // гравитация игрока
  const STEP = 1.2;      // максимальная ступенька, которую можно переступить
  const GROUND_Y = 600;  // запасной пол, пока zemla.js не подключён
  const isTouch = 'ontouchstart' in window;

  // ---------- Риг и камера ----------
  const rig = document.createElement('a-entity');
  rig.setAttribute('position', '0 ' + (window.Kubiki ? Kubiki.floorY(0, 0) : GROUND_Y) + ' 0');
  scene.appendChild(rig);

  const cam = document.createElement('a-entity');
  // active: true — наша камера становится главной,
  // иначе A-Frame продолжает рисовать со своей служебной камеры на y = 0
  cam.setAttribute('camera', 'active: true');
  cam.setAttribute('look-controls', isTouch ? 'enabled: false' : '');
  cam.setAttribute('position', '0 1.6 0'); // локальная высота глаз: +1.6 к ригу, БЕЗ GROUND_Y
  rig.appendChild(cam);

  // Служебную камеру A-Frame, если она успела появиться, убираем —
  // чтобы видом точно управлял наш риг
  const def = scene.querySelector('[data-aframe-default-camera]');
  if (def) def.parentNode.removeChild(def);

  // ---------- Состояние ----------
  let vy = 0;
  const move = { x: 0, z: 0 };

  // ---------- Прыжок ----------
  function doJump() {
    const p = rig.object3D.position;
    const fy = window.Kubiki ? Kubiki.floorY(p.x, p.z) : GROUND_Y;
    if (p.y <= fy + 0.001) vy = JUMP_V;
  }

  // ---------- Джойстик (левая половина экрана) ----------
  const joy = document.createElement('div');
  joy.style.cssText = 'position:fixed;left:20px;bottom:20px;width:120px;height:120px;' +
    'border-radius:50%;background:rgba(255,255,255,0.15);border:2px solid rgba(255,255,255,0.4);' +
    'touch-action:none;z-index:9999;';
  const knob = document.createElement('div');
  knob.style.cssText = 'position:absolute;left:35px;top:35px;width:50px;height:50px;' +
    'border-radius:50%;background:rgba(255,255,255,0.6);';
  joy.appendChild(knob);
  document.body.appendChild(joy);

  let joyId = null, joyCx = 0, joyCy = 0;

  joy.addEventListener('touchstart', function (e) {
    const t = e.changedTouches[0];
    joyId = t.identifier;
    const r = joy.getBoundingClientRect();
    joyCx = r.left + r.width / 2;
    joyCy = r.top + r.height / 2;
    e.preventDefault();
  });
  joy.addEventListener('touchmove', function (e) {
    for (const t of e.changedTouches) {
      if (t.identifier !== joyId) continue;
      const dx = t.clientX - joyCx, dy = t.clientY - joyCy;
      const len = Math.hypot(dx, dy), max = 45;
      const k = len > max ? max / len : 1;
      knob.style.left = (35 + dx * k) + 'px';
      knob.style.top = (35 + dy * k) + 'px';
      move.x = (dx * k) / max;
      move.z = (dy * k) / max;
    }
    e.preventDefault();
  });
  function joyEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null;
        knob.style.left = '35px';
        knob.style.top = '35px';
        move.x = 0; move.z = 0;
      }
    }
  }
  joy.addEventListener('touchend', joyEnd);
  joy.addEventListener('touchcancel', joyEnd);

  // ---------- Свайп-обзор (правая половина экрана) ----------
  if (isTouch) {
    let lookId = null, lastX = 0, lastY = 0;
    document.addEventListener('touchstart', function (e) {
      for (const t of e.changedTouches) {
        if (t.clientX < window.innerWidth / 2 || joy.contains(t.target)) continue;
        lookId = t.identifier; lastX = t.clientX; lastY = t.clientY;
      }
    });
    document.addEventListener('touchmove', function (e) {
      for (const t of e.changedTouches) {
        if (t.identifier !== lookId) continue;
        const rx = cam.object3D.rotation;
        rx.y -= (t.clientX - lastX) * 0.004;
        rx.x -= (t.clientY - lastY) * 0.004;
        rx.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rx.x));
        lastX = t.clientX; lastY = t.clientY;
      }
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchend', function (e) {
      for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
    });
  }

  // ---------- Кнопка прыжка (справа внизу) ----------
  const btn = document.createElement('div');
  btn.textContent = 'JUMP';
  btn.style.cssText = 'position:fixed;right:20px;bottom:20px;width:90px;height:90px;' +
    'border-radius:50%;background:rgba(255,255,255,0.2);border:2px solid rgba(255,255,255,0.5);' +
    'color:#fff;display:flex;align-items:center;justify-content:center;' +
    'font-family:sans-serif;font-size:14px;touch-action:none;z-index:9999;';
  btn.addEventListener('touchstart', function (e) { doJump(); e.preventDefault(); });
  btn.addEventListener('mousedown', doJump);
  document.body.appendChild(btn);

  // ---------- WASD для теста на ПК ----------
  const keys = {};
  document.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') doJump(); });
  document.addEventListener('keyup', e => { keys[e.code] = false; });

  // ---------- Игровой цикл ----------
  let last = performance.now();
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    let mx = move.x, mz = move.z;
    if (keys['KeyW']) mz -= 1;
    if (keys['KeyS']) mz += 1;
    if (keys['KeyA']) mx -= 1;
    if (keys['KeyD']) mx += 1;

    const rot = cam.object3D.rotation;
    const sin = Math.sin(rot.y), cos = Math.cos(rot.y);
    const p = rig.object3D.position;
    const fy = window.Kubiki ? Kubiki.floorY(p.x, p.z) : GROUND_Y;

    // стена выше ступеньки блокирует шаг
    const nx = p.x + (mx * cos - mz * sin) * SPEED * dt;
    const nz = p.z + (mx * sin + mz * cos) * SPEED * dt;
    if (!window.Kubiki || Kubiki.floorY(nx, p.z) <= fy + STEP) p.x = nx;
    if (!window.Kubiki || Kubiki.floorY(p.x, nz) <= fy + STEP) p.z = nz;

    // физика: пол берётся из рельефа Kubiki
    if (p.y > fy || vy !== 0) {
      p.y += vy * dt;
      vy -= GRAVITY * dt;
      if (p.y <= fy) { p.y = fy; vy = 0; }
    }

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
