// igrok.js — джойстик слева, кнопка прыжка справа, поворот камеры как в Minecraft
(function () {
  // ===== Настройки =====
  const SPEED = 10;     // скорость движения, м.е./с
  const JUMP_V = 9;     // начальная скорость прыжка
  const GRAVITY = 25;   // гравитация
  const EYE = 1.7;      // высота глаз над землёй
  const SENS = 0.004;   // чувствительность поворота камеры

  camera.rotation.order = 'YXZ';
  camera.rotation.set(0, 0, 0);
  camera.position.y = EYE;

  let yaw = 0;          // горизонтальный поворот камеры
  let vy = 0;           // вертикальная скорость
  let onGround = true;

  document.body.style.touchAction = 'none';

  // ===== Телефон: запрет нежелательных жестов =====
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // запрет пинч-зума в Safari
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // ===== Джойстик (слева) =====
  const joyBase = document.createElement('div');
  joyBase.style.cssText = 'position:fixed;width:120px;height:120px;border-radius:50%;' +
    'border:2px solid rgba(128,128,128,0.6);display:none;pointer-events:none;z-index:10;';
  const joyKnob = document.createElement('div');
  joyKnob.style.cssText = 'position:absolute;width:50px;height:50px;border-radius:50%;' +
    'background:rgba(128,128,128,0.5);left:35px;top:35px;';
  joyBase.appendChild(joyKnob);
  document.body.appendChild(joyBase);

  const joyVec = { x: 0, y: 0 }; // x — вправо, y — вперёд (в долях от 1)
  let joyId = null, joyCX = 0, joyCY = 0;
  const JOY_R = 50;

  // ===== Кнопка прыжка (справа) =====
  const jumpBtn = document.createElement('div');
  jumpBtn.textContent = '↑';
  jumpBtn.style.cssText = 'position:fixed;right:30px;bottom:40px;width:80px;height:80px;' +
    'border-radius:50%;border:2px solid rgba(128,128,128,0.6);background:rgba(128,128,128,0.3);' +
    'display:flex;align-items:center;justify-content:center;font-size:32px;color:gray;' +
    'z-index:10;user-select:none;-webkit-user-select:none;';
  document.body.appendChild(jumpBtn);

  function doJump() {
    if (onGround) {
      vy = JUMP_V;
      onGround = false;
    }
  }
  jumpBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    doJump();
  });

  // ===== Ввод: касания =====
  let lookId = null, lookX = 0;

  window.addEventListener('pointerdown', (e) => {
    if (e.target === jumpBtn) return;
    if (e.clientX < window.innerWidth * 0.45 && joyId === null) {
      // левая зона — джойстик
      joyId = e.pointerId;
      joyCX = e.clientX;
      joyCY = e.clientY;
      joyBase.style.display = 'block';
      joyBase.style.left = (joyCX - 60) + 'px';
      joyBase.style.top = (joyCY - 60) + 'px';
      joyKnob.style.left = '35px';
      joyKnob.style.top = '35px';
    } else if (lookId === null) {
      // правая зона — поворот камеры
      lookId = e.pointerId;
      lookX = e.clientX;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) {
      let dx = e.clientX - joyCX;
      let dy = e.clientY - joyCY;
      const len = Math.hypot(dx, dy);
      if (len > JOY_R) {
        dx = dx / len * JOY_R;
        dy = dy / len * JOY_R;
      }
      joyKnob.style.left = (35 + dx) + 'px';
      joyKnob.style.top = (35 + dy) + 'px';
      joyVec.x = dx / JOY_R;
      joyVec.y = -dy / JOY_R; // вверх на экране = вперёд
    } else if (e.pointerId === lookId) {
      yaw -= (e.clientX - lookX) * SENS; // тянешь вправо — камера вправо
      lookX = e.clientX;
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

  // ===== Физика и камера =====
  let last = performance.now();

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    // камера держится горизонтально — поворот только по горизонтали
    camera.rotation.y = yaw;

    // движение относительно взгляда камеры
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const mvx = (joyVec.x * c - joyVec.y * s) * SPEED;
    const mvz = (-joyVec.x * s - joyVec.y * c) * SPEED;
    camera.position.x += mvx * dt;
    camera.position.z += mvz * dt;

    // прыжок и гравитация
    vy -= GRAVITY * dt;
    camera.position.y += vy * dt;
    if (camera.position.y <= EYE) {
      camera.position.y = EYE;
      vy = 0;
      onGround = true;
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
