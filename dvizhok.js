// === ДВИЖОК УПРАВЛЕНИЯ (dvizhok.js) ===
(function () {
  // ---------- Стили и элементы интерфейса ----------
  const style = document.createElement('style');
  style.textContent = `
    html, body, a-scene { margin: 0; padding: 0; overflow: hidden; touch-action: none; }
    #joy {
      position: fixed; bottom: 30px; left: 30px;
      width: 130px; height: 130px; border-radius: 50%;
      background: rgba(255,255,255,0.15);
      border: 2px solid rgba(255,255,255,0.4);
      z-index: 9999; touch-action: none;
    }
    #knob {
      position: absolute; left: 50%; top: 50%;
      width: 55px; height: 55px; margin: -27.5px 0 0 -27.5px;
      border-radius: 50%; background: rgba(255,255,255,0.6);
      pointer-events: none;
    }
    #btn-jump {
      position: fixed; bottom: 45px; right: 30px;
      width: 90px; height: 90px; border-radius: 50%;
      border: none; background: rgba(255,255,255,0.3);
      color: #fff; font-size: 15px; z-index: 9999; touch-action: none;
    }
  `;
  document.head.appendChild(style);

  const joy = document.createElement('div');
  joy.id = 'joy';
  joy.appendChild(Object.assign(document.createElement('div'), { id: 'knob' }));
  document.body.appendChild(joy);

  const jumpBtn = document.createElement('button');
  jumpBtn.id = 'btn-jump';
  jumpBtn.textContent = 'Прыжок';
  document.body.appendChild(jumpBtn);

  // ---------- Игрок ----------
  const scene = document.querySelector('a-scene');
  const rig = document.createElement('a-entity');
  const cam = document.createElement('a-camera');
  cam.setAttribute('position', '0 1.6 0');
  cam.setAttribute('look-controls', 'enabled: false');
  cam.setAttribute('wasd-controls', 'enabled: false');
  rig.appendChild(cam);
  scene.appendChild(rig);

  // ---------- Настройки ----------
  const SPEED = 3;
  const JUMP_V = 4.5;
  const GRAVITY = 12;
  const LOOK_SENS = 0.005;

  // ---------- Обзор: свайп ----------
  let yaw = 0, pitch = 0;
  let lookId = null, lastX = 0, lastY = 0, mouseDown = false;
  cam.object3D.rotation.order = 'YXZ';

  function addLook(dx, dy) {
    yaw -= dx * LOOK_SENS;
    pitch -= dy * LOOK_SENS;
    const lim = Math.PI / 2 * 0.95;
    pitch = Math.max(-lim, Math.min(lim, pitch));
  }

  scene.addEventListener('touchstart', function (e) {
    for (const t of e.changedTouches) {
      if (lookId === null) { lookId = t.identifier; lastX = t.clientX; lastY = t.clientY; }
    }
  }, { passive: true });

  scene.addEventListener('touchmove', function (e) {
    for (const t of e.changedTouches) {
      if (t.identifier === lookId) {
        addLook(t.clientX - lastX, t.clientY - lastY);
        lastX = t.clientX; lastY = t.clientY;
      }
    }
    e.preventDefault();
  }, { passive: false });

  function lookEnd(e) {
    for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
  }
  scene.addEventListener('touchend', lookEnd);
  scene.addEventListener('touchcancel', lookEnd);

  scene.addEventListener('mousedown', function (e) {
    mouseDown = true; lastX = e.clientX; lastY = e.clientY;
  });
  window.addEventListener('mousemove', function (e) {
    if (mouseDown) { addLook(e.clientX - lastX, e.clientY - lastY); lastX = e.clientX; lastY = e.clientY; }
  });
  window.addEventListener('mouseup', function () { mouseDown = false; });

  // ---------- Джойстик ----------
  const knob = document.getElementById('knob');
  const joyVec = { x: 0, y: 0 };
  let joyId = null, joyMouse = false;

  function joyUpdate(t) {
    const r = joy.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = t.clientX - cx, dy = t.clientY - cy;
    const max = r.width / 2;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joyVec.x = dx / max;
    joyVec.y = dy / max;
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  }

  joy.addEventListener('touchstart', function (e) {
    joyId = e.changedTouches[0].identifier;
    joyUpdate(e.changedTouches[0]);
    e.preventDefault();
  }, { passive: false });

  joy.addEventListener('touchmove', function (e) {
    for (const t of e.changedTouches) if (t.identifier === joyId) joyUpdate(t);
    e.preventDefault();
  }, { passive: false });

  function joyEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null;
        joyVec.x = 0; joyVec.y = 0;
        knob.style.transform = 'translate(0,0)';
      }
    }
  }
  joy.addEventListener('touchend', joyEnd);
  joy.addEventListener('touchcancel', joyEnd);

  joy.addEventListener('mousedown', function (e) { joyMouse = true; joyUpdate(e); });
  window.addEventListener('mousemove', function (e) { if (joyMouse) joyUpdate(e); });
  window.addEventListener('mouseup', function () {
    if (joyMouse) { joyMouse = false; joyVec.x = 0; joyVec.y = 0; knob.style.transform = 'translate(0,0)'; }
  });

  // ---------- Прыжок ----------
  let vy = 0;
  function doJump() {
    if (rig.object3D.position.y <= 0.001) vy = JUMP_V;
  }
  jumpBtn.addEventListener('touchstart', function (e) { e.preventDefault(); doJump(); }, { passive: false });
  jumpBtn.addEventListener('mousedown', function (e) { e.preventDefault(); doJump(); });

  // ---------- WASD (тест на ПК) ----------
  const keys = {};
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (e.code === 'Space') doJump();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  // ---------- Игровой цикл ----------
  let lastT = performance.now();
  function tick(now) {
    const dt = Math.min((now - lastT) / 1000, 0.1);
    lastT = now;

    cam.object3D.rotation.y = yaw;
    cam.object3D.rotation.x = pitch;

    let mx = joyVec.x, mz = joyVec.y;
    if (keys.KeyW) mz -= 1;
    if (keys.KeyS) mz += 1;
    if (keys.KeyA) mx -= 1;
    if (keys.KeyD) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }

    const p = rig.object3D.position;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const fwd = -mz;

    p.x += (-sin * fwd + cos * mx) * SPEED * dt;
    p.z += (-cos * fwd - sin * mx) * SPEED * dt;

    if (p.y > 0 || vy !== 0) {
      p.y += vy * dt;
      vy -= GRAVITY * dt;
      if (p.y <= 0) { p.y = 0; vy = 0; }
    }

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
