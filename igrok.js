// igrok.js — управление, физика и камера (не зависит от реализации чанков)
(function () {
  const CFG = {
    height: 1.7,
    width: 0.6,
    speed: 10,       // скорость движения, м.е./с
    jumpV: 9,        // начальная скорость прыжка
    gravity: 25,     // гравитация
    sens: 0.004,     // чувствительность поворота камеры
    joyR: 50         // радиус джойстика
  };

  const state = {
    pos: { x: 0.5, y: CFG.height, z: 0.5 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    onGround: false
  };

  // Запасная заглушка, если мир ещё не загружен (пол на y = 0)
  const checkSolid = (x, y, z) => {
    if (typeof window.isSolid === 'function') return window.isSolid(x, y, z);
    return y < 0;
  };

  // Проверка столкновений хитбокса игрока с твёрдыми блоками
  function collides(px, py, pz) {
    const hw = CFG.width / 2;
    const feet = py - CFG.height;
    for (const dx of [-hw, hw]) {
      for (const dz of [-hw, hw]) {
        for (const dy of [feet + 0.05, py - 0.5, py - 0.1]) {
          if (checkSolid(px + dx, dy, pz + dz)) return true;
        }
      }
    }
    return false;
  }

  // ===== Запрет системных жестов на мобильных устройствах =====
  document.body.style.touchAction = 'none';
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // ===== UI: Плавающий джойстик (слева) =====
  const joyBase = document.createElement('div');
  joyBase.style.cssText = 'position:fixed;width:120px;height:120px;border-radius:50%;' +
    'border:2px solid rgba(128,128,128,0.6);display:none;pointer-events:none;z-index:10;';
  const joyKnob = document.createElement('div');
  joyKnob.style.cssText = 'position:absolute;width:50px;height:50px;border-radius:50%;' +
    'background:rgba(128,128,128,0.5);left:35px;top:35px;';
  joyBase.appendChild(joyKnob);
  document.body.appendChild(joyBase);

  const joyVec = { x: 0, y: 0 };
  let joyId = null, joyCX = 0, joyCY = 0;

  // ===== UI: Кнопка прыжка (справа) =====
  const jumpBtn = document.createElement('div');
  jumpBtn.textContent = '↑';
  jumpBtn.style.cssText = 'position:fixed;right:30px;bottom:40px;width:80px;height:80px;' +
    'border-radius:50%;border:2px solid rgba(128,128,128,0.6);background:rgba(128,128,128,0.3);' +
    'display:flex;align-items:center;justify-content:center;font-size:32px;color:gray;' +
    'z-index:10;user-select:none;-webkit-user-select:none;';
  document.body.appendChild(jumpBtn);

  function jump() {
    if (state.onGround) {
      state.vel.y = CFG.jumpV;
      state.onGround = false;
    }
  }
  jumpBtn.addEventListener('pointerdown', e => {
    e.stopPropagation();
    jump();
  });

  // ===== Обработка касаний =====
  let lookId = null, lookX = 0, lookY = 0;

  window.addEventListener('pointerdown', e => {
    if (e.target === jumpBtn) return;
    if (e.clientX < window.innerWidth * 0.45 && joyId === null) {
      joyId = e.pointerId;
      joyCX = e.clientX;
      joyCY = e.clientY;
      joyBase.style.display = 'block';
      joyBase.style.left = (joyCX - 60) + 'px';
      joyBase.style.top = (joyCY - 60) + 'px';
      joyKnob.style.left = '35px';
      joyKnob.style.top = '35px';
    } else if (lookId === null) {
      lookId = e.pointerId;
      lookX = e.clientX;
      lookY = e.clientY;
    }
  });

  window.addEventListener('pointermove', e => {
    if (e.pointerId === joyId) {
      let dx = e.clientX - joyCX;
      let dy = e.clientY - joyCY;
      const len = Math.hypot(dx, dy);
      if (len > CFG.joyR) {
        dx = dx / len * CFG.joyR;
        dy = dy / len * CFG.joyR;
      }
      joyKnob.style.left = (35 + dx) + 'px';
      joyKnob.style.top = (35 + dy) + 'px';
      joyVec.x = dx / CFG.joyR;
      joyVec.y = -dy / CFG.joyR;
    } else if (e.pointerId === lookId) {
      state.yaw -= (e.clientX - lookX) * CFG.sens;
      state.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, state.pitch - (e.clientY - lookY) * CFG.sens));
      lookX = e.clientX;
      lookY = e.clientY;
    }
  });

  function releasePointer(e) {
    if (e.pointerId === joyId) {
      joyId = null;
      joyVec.x = 0;
      joyVec.y = 0;
      joyBase.style.display = 'none';
    }
    if (e.pointerId === lookId) lookId = null;
  }
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);

  // ===== Шаг физики (вызывается из главного цикла сцены) =====
  function update(dt, camera) {
    const s = Math.sin(state.yaw), c = Math.cos(state.yaw);
    state.vel.x = (joyVec.x * c - joyVec.y * s) * CFG.speed;
    state.vel.z = (-joyVec.x * s - joyVec.y * c) * CFG.speed;
    state.vel.y -= CFG.gravity * dt;

    const moveAxis = (axis, amt) => {
      if (!amt) return;
      const old = state.pos[axis];
      state.pos[axis] += amt;
      if (collides(state.pos.x, state.pos.y, state.pos.z)) {
        state.pos[axis] = old;
        if (axis === 'y') {
          if (state.vel.y < 0) state.onGround = true;
          state.vel.y = 0;
        }
      }
    };

    moveAxis('x', state.vel.x * dt);
    moveAxis('z', state.vel.z * dt);
    moveAxis('y', state.vel.y * dt);

    if (!collides(state.pos.x, state.pos.y - 0.05, state.pos.z)) {
      state.onGround = false;
    }

    if (camera) {
      camera.rotation.order = 'YXZ';
      camera.rotation.y = state.yaw;
      camera.rotation.x = state.pitch;
      camera.position.set(state.pos.x, state.pos.y, state.pos.z);
    }
  }

  // Публичный интерфейс игрока для внешнего мира
  window.Player = { state, update, jump, constants: CFG };
})();
