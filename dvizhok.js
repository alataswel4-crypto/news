// player.js — игрок: физика, управление, камера
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export class Player {
  constructor(scene, camera, physicsWorld, renderer) {
    this.scene = scene;
    this.camera = camera;
    this.world = physicsWorld;
    this.renderer = renderer;

    this.eyeHeight = 1.7;
    this.radius = 0.6;
    this.moveSpeed = 8;
    this.jumpSpeed = 14;

    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;

    this.moveInput = { x: 0, y: 0 }; // джойстик
    this.jumpRequested = false;
    this.isTouch = 'ontouchstart' in window;

    this._createPhysics();
    this._setupDesktop();
    if (this.isTouch) this._setupTouch();
  }

  _createPhysics() {
    const shape = new CANNON.Sphere(this.radius);
    this.body = new CANNON.Body({
      mass: 60,
      shape,
      position: new CANNON.Vec3(0, 500, 0), // старт на высоте 500
      fixedRotation: true,
      linearDamping: 0.01,
    });
    this.world.addBody(this.body);
  }

  _setupDesktop() {
    this.keys = {};
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space') this.jumpRequested = true;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    this.renderer.domElement.addEventListener('click', () => {
      if (!this.isTouch) this.renderer.domElement.requestPointerLock();
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === this.renderer.domElement) {
        this.yaw -= e.movementX * 0.002;
        this.pitch -= e.movementY * 0.002;
        this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
      }
    });
  }

  _setupTouch() {
    // --- Джойстик слева ---
    const base = document.createElement('div');
    base.style.cssText = `
      position:fixed;left:40px;bottom:40px;width:120px;height:120px;border-radius:50%;
      background:rgba(255,255,255,0.2);border:2px solid rgba(255,255,255,0.5);
      touch-action:none;z-index:1000;user-select:none;`;
    const knob = document.createElement('div');
    knob.style.cssText = `
      position:absolute;left:30px;top:30px;width:60px;height:60px;border-radius:50%;
      background:rgba(255,255,255,0.6);`;
    base.appendChild(knob);
    document.body.appendChild(base);

    const joy = { active: false, pid: null, cx: 0, cy: 0, base, knob };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joy.active = true; joy.pid = e.pointerId;
      const r = base.getBoundingClientRect();
      joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2;
      base.setPointerCapture(e.pointerId);
    });
    base.addEventListener('pointermove', (e) => {
      if (!joy.active || e.pointerId !== joy.pid) return;
      let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
      const max = 40, len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.moveInput.x = dx / max;
      this.moveInput.y = dy / max;
    });
    const endJoy = (e) => {
      if (e.pointerId !== joy.pid) return;
      joy.active = false; joy.pid = null;
      knob.style.transform = 'translate(0,0)';
      this.moveInput.x = 0; this.moveInput.y = 0;
    };
    base.addEventListener('pointerup', endJoy);
    base.addEventListener('pointercancel', endJoy);

    // --- Кнопка прыжка справа ---
    const jumpBtn = document.createElement('button');
    jumpBtn.textContent = 'JUMP';
    jumpBtn.style.cssText = `
      position:fixed;right:40px;bottom:60px;width:80px;height:80px;border-radius:50%;
      background:rgba(255,255,255,0.3);border:2px solid rgba(255,255,255,0.6);
      color:#fff;font-weight:bold;font-size:14px;touch-action:none;z-index:1000;user-select:none;`;
    jumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.jumpRequested = true; });
    document.body.appendChild(jumpBtn);

    // --- Поворот камеры: драг по правой половине ---
    this._lookPid = null;
    this._lookLast = { x: 0, y: 0 };
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.clientX > window.innerWidth / 2 && this._lookPid === null) {
        this._lookPid = e.pointerId;
        this._lookLast.x = e.clientX; this._lookLast.y = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._lookPid) return;
      const dx = e.clientX - this._lookLast.x;
      const dy = e.clientY - this._lookLast.y;
      this._lookLast.x = e.clientX; this._lookLast.y = e.clientY;
      this.yaw -= dx * 0.005;
      this.pitch -= dy * 0.005;
      this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
    });
    const endLook = (e) => { if (e.pointerId === this._lookPid) this._lookPid = null; };
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);
  }

  // вызывать ДО world.step()
  update() {
    // ввод с клавиатуры
    let forward = 0, right = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) forward += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) forward -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) right += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) right -= 1;

    // джойстик (в экране Y вниз → инвертируем)
    if (this.isTouch) {
      forward -= this.moveInput.y;
      right += this.moveInput.x;
    }

    const len = Math.hypot(forward, right);
    if (len > 1) { forward /= len; right /= len; }

    // поворот вектора движения по yaw (камера смотрит в -Z при yaw=0)
    const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    const vx = (right * cosY - forward * sinY) * this.moveSpeed;
    const vz = (-right * sinY - forward * cosY) * this.moveSpeed;

    this.body.velocity.x = vx;
    this.body.velocity.z = vz;

    // определение "на земле" по контактам прошлого шага
    this.onGround = false;
    for (const c of this.world.contacts) {
      if (c.bi === this.body && -c.ni.y > 0.5) { this.onGround = true; break; }
      if (c.bj === this.body && c.ni.y > 0.5) { this.onGround = true; break; }
    }

    if (this.jumpRequested && this.onGround) {
      this.body.velocity.y = this.jumpSpeed;
    }
    this.jumpRequested = false;
  }

  // вызывать ПОСЛЕ world.step()
  syncCamera() {
    this.camera.position.set(
      this.body.position.x,
      this.body.position.y + this.eyeHeight,
      this.body.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }
}