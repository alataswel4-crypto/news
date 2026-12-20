/* ===== ИГРОК + СЦЕНА ===== */
/* three.js подключается в главном файле (game.html) обычным тегом <script>. */

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 120, 400);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 500);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
scene.add(new THREE.DirectionalLight(0xffffff, 1));
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
window.scene = scene;
window.BlockMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
window.render = () => renderer.render(scene, camera);
addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
});

const PLAYER = {
    height: 1.7, width: 0.6, walkSpeed: 4.3, jumpSpeed: 8, gravity: 24,
    lookSens: 0.0035, joyRadius: 70, eyeStart: 40
};
const S = {
    pos: { x: 0.5, y: PLAYER.eyeStart, z: 0.5 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0, pitch: 0, onGround: false,
    joystick: { x: 0, y: 0, active: false }
};

function applyRotation() {
    S.pitch = Math.max(-1.56, Math.min(1.56, S.pitch));
    camera.rotation.order = 'YXZ';
    camera.rotation.y = S.yaw;
    camera.rotation.x = S.pitch;
    camera.position.set(S.pos.x, S.pos.y, S.pos.z);
}

/* столкновение коробки игрока с миром */
function collides(px, py, pz) {
    const hw = PLAYER.width / 2, feet = py - PLAYER.height;
    for (const dx of [-hw, hw])
        for (const dz of [-hw, hw])
            for (const dy of [feet + 0.05, py - 0.1, py - 0.5])
                if (isSolid(px + dx, dy, pz + dz)) return true;
    return false;
}

function updatePlayer(dt) {
    let mx = S.joystick.x, mz = S.joystick.y;
    if (!S.joystick.active) { mx = 0; mz = 0; }
    else { const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } }
    const sin = Math.sin(S.yaw), cos = Math.cos(S.yaw);
    S.vel.x = (-mz * sin + mx * cos) * PLAYER.walkSpeed;
    S.vel.z = (-mz * cos - mx * sin) * PLAYER.walkSpeed;
    S.vel.y -= PLAYER.gravity * dt;
    const move = (axis, amt) => {
        if (!amt) return;
        const old = S.pos[axis];
        S.pos[axis] += amt;
        if (collides(S.pos.x, S.pos.y, S.pos.z)) {
            S.pos[axis] = old;
            if (axis === 'y') { if (S.vel.y < 0) S.onGround = true; S.vel.y = 0; }
        }
    };
    move('x', S.vel.x * dt);
    move('z', S.vel.z * dt);
    move('y', S.vel.y * dt);
    if (!collides(S.pos.x, S.pos.y - 0.05, S.pos.z)) S.onGround = false;
    applyRotation();
}

function jump() { if (S.onGround) { S.vel.y = PLAYER.jumpSpeed; S.onGround = false; } }

/* ---------- джойстик слева ---------- */
const joy = document.createElement('div');
joy.style.cssText = 'position:fixed;left:0;bottom:0;width:45vw;height:45vh;z-index:100;touch-action:none;';
document.body.appendChild(joy);
const joyBase = document.createElement('div');
joyBase.style.cssText = 'position:absolute;width:120px;height:120px;border-radius:50%;background:rgba(255,255,255,.15);border:2px solid rgba(255,255,255,.4);left:30px;bottom:40px;pointer-events:none;';
joy.appendChild(joyBase);
const stick = document.createElement('div');
stick.style.cssText = 'position:absolute;width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.55);left:63px;bottom:73px;pointer-events:none;';
joyBase.appendChild(stick);

let joyId = null;
function joyMove(t) {
    const r = joyBase.getBoundingClientRect();
    let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), m = PLAYER.joyRadius;
    if (d > m) { dx = dx / d * m; dy = dy / d * m; }
    stick.style.left = (63 + dx) + 'px';
    stick.style.bottom = (73 - dy) + 'px';
    S.joystick.x = dx / m; S.joystick.y = dy / m; S.joystick.active = true;
}
function joyEnd() {
    joyId = null;
    stick.style.left = '63px'; stick.style.bottom = '73px';
    S.joystick.x = 0; S.joystick.y = 0; S.joystick.active = false;
}
joy.addEventListener('touchstart', e => {
    e.preventDefault();
    if (joyId === null) { joyId = e.changedTouches[0].identifier; joyMove(e.changedTouches[0]); }
}, { passive: false });
joy.addEventListener('touchmove', e => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === joyId) joyMove(t);
}, { passive: false });
joy.addEventListener('touchend', e => {
    for (const t of e.changedTouches) if (t.identifier === joyId) joyEnd();
});

/* ---------- кнопка прыжка справа ---------- */
const jb = document.createElement('div');
jb.style.cssText = 'position:fixed;right:30px;bottom:60px;width:90px;height:90px;border-radius:50%;background:rgba(255,255,255,.25);border:2px solid rgba(255,255,255,.5);z-index:100;display:flex;align-items:center;justify-content:center;font-size:36px;color:#fff;user-select:none;touch-action:none;';
jb.textContent = '⬆';
document.body.appendChild(jb);
jb.addEventListener('touchstart', e => { e.preventDefault(); jump(); }, { passive: false });

/* ---------- камера свайпом ---------- */
let lookId = null, lx = 0, ly = 0;
document.addEventListener('touchstart', e => {
    for (const t of e.changedTouches)
        if (lookId === null && !joy.contains(t.target) && t.target !== jb) {
            lookId = t.identifier; lx = t.clientX; ly = t.clientY;
        }
}, { passive: true });
document.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) if (t.identifier === lookId) {
        S.yaw -= (t.clientX - lx) * PLAYER.lookSens;
        S.pitch -= (t.clientY - ly) * PLAYER.lookSens;
        lx = t.clientX; ly = t.clientY;
    }
}, { passive: true });
document.addEventListener('touchend', e => {
    for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
});

window.Player = { state: S, update: updatePlayer, jump, constants: PLAYER };
