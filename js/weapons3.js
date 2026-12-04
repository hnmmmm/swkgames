// 추가 무기 20종 (총 50종)
import * as THREE from 'three';
import { S, rnd } from './state.js?v=20261205045241';
import { T } from './textures.js?v=20261205045241';
import { damageAt, queryBlocks, hurt, castPick } from './school.js?v=20261205045241';
import { knockTrees } from './city.js?v=20261205045241';
import { dust, sparks, COL, shake, crash, tone, noise, loop, decal, fireFx, dustFx, bitFx, glassSfx, shockwave } from './fx.js?v=20261205045241';
import { FX, WARM, g, camFlat, std, basic, toastFn, forEachDyn, push, flash, projectile, sweeper } from './wcore.js?v=20261205045241';
import { holdBeam, lane } from './weapons2.js?v=20261205045241';

const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const C = h => new THREE.Color(h);
const mesh = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; return m; };
const ic = s => `<svg viewBox="0 0 40 40" aria-hidden="true">${s}</svg>`;
const add = (...o) => g().add(...o), rem = (...o) => g().remove(...o);
const blocksNear = (p, r) => queryBlocks(p, r).filter(b => b.state === 0);
// 하늘에서 떨어지는 물체 (떨어지는 동안 그림자 표시, 닿으면 onHit)
function dropFrom(p, obj, dur, onHit, height = 100) {
  const sh = mesh(new THREE.CircleGeometry(1, 32), basic({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }), false);
  sh.rotation.x = -Math.PI / 2; sh.position.set(p.x, p.y + 0.3, p.z);
  add(obj, sh);
  let t = 0;
  FX.push({
    update(dt) {
      t += dt; const k = Math.min(1, t / dur);
      obj.position.set(p.x, p.y + height * (1 - k * k), p.z);
      sh.material.opacity = 0.45 * k; sh.scale.setScalar(2 + 6 * k);
      if (k < 1) return true;
      onHit(); return false;
    },
    dispose() { rem(obj, sh); },
  });
}

/* ---- 고무오리 ---- */
const duckY = std(0xffd21f, { roughness: 0.35 }), duckO = std(0xff7a1a, { roughness: 0.4 }), black = std(0x111111);
function duck(p) {
  const m = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(3, 24, 16), duckY); body.scale.set(1.2, 0.9, 1);
  const head = mesh(new THREE.SphereGeometry(1.8, 20, 14), duckY); head.position.set(2.2, 2.4, 0);
  const beak = mesh(new THREE.ConeGeometry(0.7, 1.6, 12), duckO); beak.rotation.z = -Math.PI / 2; beak.position.set(4.1, 2.2, 0);
  for (const z of [-0.8, 0.8]) { const e = mesh(new THREE.SphereGeometry(0.25, 8, 6), black, false); e.position.set(3.3, 2.9, z); m.add(e); }
  m.add(body, head, beak);
  const [cx, cz] = camFlat(p);
  projectile({ pos: new THREE.Vector3(p.x, p.y + 45, p.z), vel: { x: -cx * 3, y: -18, z: -cz * 3 }, r: 3.2, density: 1.6, mesh: m, dmgK: 10, radK: 0.06, rad0: 3.4, bounce: 0.85, life: 10 });
  tone(900, 500, 0.3, 0.2, 'square');
}

/* ---- 핀볼 ---- */
const chrome = std(0xe6e9ee, { metalness: 1, roughness: 0.08 });
function pinball(p) {
  const L = lane(p, 30, 0, 2.6);
  projectile({ pos: L.a, vel: { x: L.dx * 40, y: 6, z: L.dz * 40 }, r: 2.4, density: 6, mesh: mesh(new THREE.SphereGeometry(2.4, 28, 18), chrome), dmgK: 7.5, radK: 0.05, rad0: 2, bounce: 0.95, life: 12 });
  tone(1200, 1600, 0.1, 0.2, 'square');
}

/* ---- 손가락 튕기기 ---- */
const skin = std(0xf2c7a5, { roughness: 0.6 });
function flick(p) {
  const f = new THREE.Group();
  const finger = mesh(new THREE.CapsuleGeometry(1.6, 8, 8, 16), skin); finger.rotation.z = Math.PI / 2; f.add(finger);
  const nail = mesh(new THREE.BoxGeometry(0.4, 2.2, 2.2), std(0xf7e2d6, { roughness: 0.3 })); nail.position.x = 5.4; f.add(nail);
  const [cx, cz] = camFlat(p);
  f.position.set(p.x + cx * 9, p.y + 1.5, p.z + cz * 9); f.rotation.y = Math.atan2(-cz, cx) + Math.PI;
  add(f);
  let t = 0, done = false;
  FX.push({
    update(dt) {
      t += dt;
      const k = Math.min(1, t / 0.18);
      f.position.set(p.x + cx * (9 - 4 * k), p.y + 1.5, p.z + cz * (9 - 4 * k));
      if (k >= 1 && !done) {
        done = true;
        const n = damageAt(p, 4.2, 300, { power: 30, bias: { x: -cx * 40, y: 10, z: -cz * 40 } });
        tone(1500, 400, 0.08, 0.3, 'square'); crash(0.4); if (n) shockwave(p, 6, 0xffffff);
      }
      return t < 0.6;
    },
    dispose() { rem(f); },
  });
}

/* ---- 돌풍 부채 (누르기) ---- */
let fan = null;
const fanMat = std(0xf5e1b8, { roughness: 0.6, side: THREE.DoubleSide });
const fanW = {
  down() {
    if (fan) return;
    const m = new THREE.Group();
    for (let i = 0; i < 9; i++) { const b = mesh(new THREE.PlaneGeometry(1.6, 9), fanMat); b.position.y = 4.5; const piv = new THREE.Group(); piv.rotation.z = (i - 4) * 0.18; piv.add(b); m.add(piv); }
    add(m); fan = { m, acc: 0, snd: loop('wind') };
  },
  up() { if (!fan) return; fan.snd.stop(); rem(fan.m); fan = null; },
  update(dt) {
    if (!fan) return;
    const p = castPick(); if (!p) return;
    const [cx, cz] = camFlat(p), src = V.set(p.x + cx * 26, p.y + 6, p.z + cz * 26);
    fan.m.position.copy(src); fan.m.lookAt(p); fan.m.rotation.z = Math.sin(S.clock * 14) * 0.25;
    fan.snd.set(0.6);
    forEachDyn(b => { const dx = b.x - src.x, dz = b.z - src.z, d = Math.hypot(dx, dz) || 1; if (d < 60 && (dx * -cx + dz * -cz) / d > 0.75) push(b, -cx * 40, 8, -cz * 40, dt); });
    fan.acc += dt;
    if (fan.acc > 0.12) {
      fan.acc = 0;
      for (const b of blocksNear(p, 9)) if (b.kind === 'glass' || b.hp < b.max * 0.5) hurt(b, 4, -cx * 14, 3, -cz * 14);
      for (let i = 0; i < 12; i++) dustFx.emit(src.x + rnd(4), src.y + rnd(3), src.z + rnd(4), -cx * 30 + rnd(4), rnd(2), -cz * 30 + rnd(4), COL.dust[2], 1.2, 0);
      knockTrees(p, 8, { x: -cx * 10, z: -cz * 10 });
    }
  },
};

/* ---- 박치기 염소 ---- */
const goatMat = std(0xf0ece2, { roughness: 0.9, flatShading: true }), hornMat = std(0x6b5a45, { roughness: 0.7 });
function goat(p) {
  const L = lane(p, 50, 25, 0);
  const m = new THREE.Group();
  const body = mesh(new THREE.BoxGeometry(5, 4, 9), goatMat); body.position.y = 6;
  const head = mesh(new THREE.BoxGeometry(3, 3, 3.6), goatMat); head.position.set(0, 7.5, 5.5);
  for (const s of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(1.2, 0.4, 8, 12, Math.PI * 1.3), hornMat); h.position.set(s * 1.2, 9.4, 5); h.rotation.y = Math.PI / 2; m.add(h); }
  for (const [x, z] of [[-1.8, -3], [1.8, -3], [-1.8, 3], [1.8, 3]]) { const l = mesh(new THREE.BoxGeometry(1, 4.5, 1), goatMat); l.position.set(x, 2.2, z); m.add(l); }
  m.add(body, head);
  sweeper({ mesh: m, dur: L.a.distanceTo(L.b) / 22, r: 3.6, dmg: 90, every: 0.06, opts: { power: 10, bias: { x: L.dx * 18, y: 5, z: L.dz * 18 }, cyl: 6 },
    at(k, P, mm, t) { P.lerpVectors(L.a, L.b, k); mm.position.set(P.x, Math.abs(Math.sin(t * 14)) * 1.2, P.z); mm.rotation.y = Math.atan2(L.dx, L.dz); P.x += L.dx * 6; P.z += L.dz * 6; P.y = 4; } });
  tone(400, 300, 0.5, 0.2, 'sawtooth');
}

/* ---- 요요 ---- */
const yoyoMat = std(0xe53935, { roughness: 0.35 });
function yoyo(p) {
  const m = new THREE.Group();
  for (const s of [-1, 1]) { const d = mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.6, 28), yoyoMat); d.rotation.x = Math.PI / 2; d.position.z = s * 1.1; m.add(d); }
  const str = mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 4), basic({ color: 0xffffff }), false);
  add(m, str);
  const top = p.y + 70;
  let t = 0, hits = 0;
  FX.push({
    update(dt) {
      t += dt;
      const ph = (t % 1.2) / 1.2, y = top - (top - p.y - 1) * Math.sin(ph * Math.PI);
      m.position.set(p.x, y, p.z); m.rotation.z += dt * 25;
      str.position.set(p.x, (top + y) / 2, p.z); str.scale.y = top - y;
      if (ph > 0.45 && ph < 0.55 && hits < Math.floor(t / 1.2) + 1) { hits++; const n = damageAt(p, 5.5, 170, { power: 8, bias: { x: 0, y: -8, z: 0 } }); if (n) { dust(p, 30, 3, 4); shockwave(p, 8, 0xe53935); crash(0.6); } }
      return t < 3.6;
    },
    dispose() { rem(m, str); },
  });
}

/* ---- 거대 피아노 ---- */
const pianoMat = std(0x111111, { roughness: 0.25, metalness: 0.2 }), keyW = std(0xfafafa), keyB = std(0x111111);
function piano(p) {
  const m = new THREE.Group();
  const body = mesh(new THREE.BoxGeometry(8, 6, 5), pianoMat); body.position.y = 3;
  const keys = mesh(new THREE.BoxGeometry(7.4, 0.4, 1.4), keyW); keys.position.set(0, 4.2, 3);
  m.add(body, keys);
  for (let i = 0; i < 10; i++) { const k = mesh(new THREE.BoxGeometry(0.35, 0.3, 0.8), keyB, false); k.position.set(-3.3 + i * 0.75, 4.5, 2.7); m.add(k); }
  m.rotation.set(0.3, Math.random() * 6, 0.2);
  dropFrom(p, m, 1.1, () => {
    const n = damageAt(p, 9, 210, { power: 9, bias: { x: 0, y: -14, z: 0 } });
    dust(p, 120, 6, 8); shake.v += 0.9; shockwave(p, 14, 0xffffff);
    for (const f of [262, 330, 392, 523]) tone(f, f * 0.98, 1.2, 0.12, 'triangle');
    crash(1.6); if (p.y < 1.5) decal(p.x, 0, p.z, 7);
    if (n > 30) toastFn('쾅 ~♪');
  });
}

/* ---- 비눗방울 ---- */
const bubMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe9ff, roughness: 0, metalness: 0.1, transparent: true, opacity: 0.35, iridescence: 1, depthWrite: false });
WARM.push(bubMat);
function bubbles(p) {
  const targets = blocksNear(p, 12).sort(() => Math.random() - 0.5).slice(0, 14);
  for (const b of targets) {
    const m = mesh(new THREE.SphereGeometry(Math.max(b.hx, b.hy) * 1.6 + 0.6, 20, 14), bubMat, false); m.position.set(b.x, b.y, b.z); add(m);
    let t = 0;
    hurt(b, 999, 0, 6 + Math.random() * 3, 0);
    FX.push({
      update(dt) {
        t += dt;
        if (b.state === 1) { const v = b.body.linvel(); b.body.setLinvel({ x: v.x * 0.9, y: 4, z: v.z * 0.9 }, true); m.position.set(b.x, b.y, b.z); }
        if (t < 2.4) return true;
        for (let i = 0; i < 10; i++) bitFx.emit(m.position.x, m.position.y, m.position.z, rnd(4), rnd(4), rnd(4), COL.glass, 0.6, 2);
        tone(1400, 2200, 0.06, 0.06, 'sine');
        return false;
      },
      dispose() { rem(m); },
    });
  }
  if (!targets.length) toastFn('비눗방울이 잡을 게 없어');
}

/* ---- 거대 팽이 ---- */
const topMat = std(0x2f7dd1, { roughness: 0.3, metalness: 0.3, flatShading: true });
function spinTop(p) {
  const m = new THREE.Group();
  const c1 = mesh(new THREE.ConeGeometry(5, 6, 10), topMat); c1.rotation.x = Math.PI; c1.position.y = 3;
  const c2 = mesh(new THREE.CylinderGeometry(5, 3, 2, 10), std(0xffd400, { flatShading: true })); c2.position.y = 7;
  const tip = mesh(new THREE.CylinderGeometry(0.6, 0.6, 3, 8), std(0xdddddd)); tip.position.y = 9.5;
  m.add(c1, c2, tip);
  const pos = new THREE.Vector3(p.x, 0, p.z), vel = new THREE.Vector3(rnd(1), 0, rnd(1)).normalize().multiplyScalar(9);
  const snd = loop('ufo');
  sweeper({ mesh: m, dur: 7, r: 5.2, dmg: 85, every: 0.07, opts: { power: 9, cyl: 10, bias: { x: 0, y: 4, z: 0 } },
    at(k, P, mm, t) { pos.addScaledVector(vel, 1 / 60); if (Math.random() < 0.02) vel.applyAxisAngle(UP, rnd(1.2)); P.set(pos.x, 0, pos.z); mm.position.set(pos.x, 0, pos.z); mm.rotation.y = t * 30; mm.rotation.z = Math.sin(t * 3) * 0.15 * k; snd.set(0.15); sparks(V.set(pos.x, 0.3, pos.z), 2, COL.fire, 5, 8); },
    onEnd() { snd.stop(); } });
}

/* ---- 개구리 혀 ---- */
const frogMat = std(0x4caf50, { roughness: 0.5 }), tongueMat = std(0xff6f91, { roughness: 0.4 });
function frog(p) {
  const [cx, cz] = camFlat(p);
  const base = new THREE.Vector3(p.x + cx * 30, 0, p.z + cz * 30);
  const fr = mesh(new THREE.SphereGeometry(5, 24, 16), frogMat); fr.scale.set(1.2, 0.8, 1); fr.position.set(base.x, 4, base.z);
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(1.4, 12, 10), std(0xffffff)); e.position.set(s * 2, 3.5, 2.6); const pu = mesh(new THREE.SphereGeometry(0.7, 8, 6), black, false); pu.position.set(0, 0, 1); e.add(pu); fr.add(e); }
  fr.lookAt(p.x, 4, p.z);
  const tg = mesh(new THREE.CylinderGeometry(0.7, 0.7, 1, 10), tongueMat);
  add(fr, tg);
  let t = 0, grabbed = [];
  FX.push({
    update(dt) {
      t += dt;
      const out = t < 0.25 ? t / 0.25 : t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.4);
      const src = V.set(base.x, 5, base.z), dst = new THREE.Vector3().lerpVectors(src, p, out);
      tg.position.copy(src).add(dst).multiplyScalar(0.5); tg.scale.y = Math.max(0.1, src.distanceTo(dst));
      tg.quaternion.setFromUnitVectors(UP, dst.clone().sub(src).normalize());
      if (t >= 0.25 && !grabbed.length) {
        damageAt(p, 5, 360, { power: 0, bias: { x: 0, y: 2, z: 0 } });
        forEachDyn(b => { if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < 5 && grabbed.length < 8) grabbed.push(b); });
        tone(300, 900, 0.15, 0.2, 'square');
      }
      for (const b of grabbed) if (b.state === 1) b.body.setLinvel({ x: (dst.x - b.x) * 8, y: (dst.y - b.y) * 8, z: (dst.z - b.z) * 8 }, true);
      return t < 0.95;
    },
    dispose() { rem(fr, tg); },
  });
}

/* ---- 물대포 (누르기) ---- */
const WATER = [C(0x9fd8ff), C(0xe8f7ff), C(0x5fb6f5)];
const water = holdBeam({ color: [0.6, 1.4, 2.4], r1: 0.9, r2: 1.8, op: 0.35, srcOff: p => { const [cx, cz] = camFlat(p); return [cx * 32, 9, cz * 32]; }, every: 0.06, light: 0x9fd8ff, sound: 'wind',
  onHit(p) {
    const [cx, cz] = camFlat(p);
    for (const b of blocksNear(p, 3)) hurt(b, b.kind === 'glass' ? 12 : 3.5, -cx * 16, 4, -cz * 16);
    forEachDyn(b => { if (Math.hypot(b.x - p.x, b.z - p.z) < 8) push(b, -cx * 30, 6, -cz * 30, 0.06); });
    for (let i = 0; i < 12; i++) bitFx.emit(p.x, p.y + 0.5, p.z, rnd(5) - cx * 4, Math.random() * 6, rnd(5) - cz * 4, WATER[i % 3], 0.8, 9);
  } });
// 물대포는 하늘이 아니라 카메라 쪽에서 쏜다
const waterHold = water;

/* ---- 레이저 그리드 ---- */
const gridMat = basic({ color: new THREE.Color(3, 0.6, 0.6), toneMapped: false });
function laserGrid(p) {
  const [cx, cz] = camFlat(p), rx = -cz, rz = cx, n = 5;
  const beams = [];
  for (let i = 0; i < n; i++) { const b = mesh(new THREE.BoxGeometry(0.4, 40, 0.4), gridMat, false); add(b); beams.push(b); }
  const snd = loop('laser');
  sweeper({ dur: 2.6, r: 2.2, dmg: 0, every: 0.05,
    at(k, P, mm, t) {
      const s = -24 + 48 * k;
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * 7, x = p.x + rx * o + cx * s, z = p.z + rz * o + cz * s;
        beams[i].position.set(x, 20, z);
        if (Math.random() < 0.8) { for (let h = 0; h <= 18; h += 3.5) damageAt(V.set(x, h, z), 2.4, 45, { power: 3, vaporize: true }); sparks(V.set(x, 0.5, z), 3, COL.fire, 4, 8); }
      }
      P.copy(p); snd.set(0.15);
    },
    onEnd() { snd.stop(); beams.forEach(b => rem(b)); } });
  toastFn('레이저 그리드!');
}

/* ---- 지각 융기 (땅에서 가시) ---- */
const spikeMat = std(0x6d5845, { roughness: 1, flatShading: true });
function spikes(p) {
  const list = [];
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * 6.28, r = Math.random() * 13;
    const s = mesh(new THREE.ConeGeometry(1.6 + Math.random(), 10 + Math.random() * 6, 6), spikeMat);
    s.position.set(p.x + Math.cos(a) * r, -8, p.z + Math.sin(a) * r); s.rotation.set(rnd(0.3), Math.random() * 6, rnd(0.3));
    add(s); list.push(s);
  }
  let t = 0, done = false;
  FX.push({
    update(dt) {
      t += dt; const k = Math.min(1, t / 0.35);
      for (const s of list) s.position.y = -8 + 12 * k * k;
      if (k >= 1 && !done) {
        done = true;
        for (const s of list) damageAt(V.set(s.position.x, 4, s.position.z), 5, 340, { power: 4, bias: { x: 0, y: 18, z: 0 }, cyl: 8 });
        shake.v += 1; crash(1.5); dust(p, 120, 9, 6); shockwave(p, 16, 0xa1887f);
      }
      if (t > 2) for (const s of list) s.position.y -= dt * 8;
      return t < 3;
    },
    dispose() { list.forEach(s => rem(s)); },
  });
}

/* ---- 공룡 발자국 행진 ---- */
const dinoFoot = std(0x5a8f3c, { roughness: 0.7, flatShading: true });
function dinoMarch(p) {
  const [cx, cz] = camFlat(p);
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, q = new THREE.Vector3(p.x - cx * (i - 2) * 9 + cz * side * 4, p.y, p.z - cz * (i - 2) * 9 - cx * side * 4);
    setTimeout(() => {
      if (!S.W) return;
      const f = new THREE.Group();
      const sole = mesh(new THREE.SphereGeometry(1, 16, 10), dinoFoot); sole.scale.set(5, 2, 7); sole.position.y = 2; f.add(sole);
      const leg = mesh(new THREE.CylinderGeometry(3.6, 4.6, 90, 14), dinoFoot); leg.position.y = 46; f.add(leg);
      dropFrom(q, f, 0.35, () => { damageAt(q, 8.5, 260, { power: 7, bias: { x: 0, y: -16, z: 0 } }); dust(q, 60, 5, 6); shake.v += 0.6; crash(1); shockwave(q, 10, 0x8d6e63); knockTrees(q, 10); }, 90);
    }, i * 420);
  }
  tone(70, 50, 2.5, 0.15, 'sawtooth');
}

/* ---- 거대 로봇 주먹 ---- */
const robotMat = std(0x9aa3ab, { metalness: 0.9, roughness: 0.3 }), robotRed = std(0xd62828, { metalness: 0.4, roughness: 0.4 });
function robotPunch(p) {
  for (let i = 0; i < 2; i++) setTimeout(() => {
    if (!S.W) return;
    const q = new THREE.Vector3(p.x + rnd(i * 6), p.y, p.z + rnd(i * 6));
    const f = new THREE.Group();
    const fist = mesh(new THREE.BoxGeometry(9, 8, 9), robotMat); fist.position.y = 4;
    const arm = mesh(new THREE.CylinderGeometry(3, 3, 80, 16), robotMat); arm.position.y = 48;
    const band = mesh(new THREE.CylinderGeometry(3.4, 3.4, 2, 16), robotRed); band.position.y = 10;
    f.add(fist, arm, band);
    dropFrom(q, f, 0.45, () => { damageAt(q, 10, 260, { power: 10, bias: { x: 0, y: -20, z: 0 } }); dust(q, 160, 7, 9); shake.v += 1.2; crash(2); shockwave(q, 18, 0xffd400); tone(80, 40, 0.5, 0.5); }, 110);
  }, i * 900);
}

/* ---- 우주 정거장 추락 ---- */
const satMat = std(0xcfd6dd, { metalness: 0.8, roughness: 0.3 }), panelMat = std(0x1f3a7a, { metalness: 0.5, roughness: 0.2 });
function satellite(p) {
  const m = new THREE.Group();
  const core = mesh(new THREE.CylinderGeometry(3, 3, 14, 16), satMat); core.rotation.z = Math.PI / 2; m.add(core);
  for (const s of [-1, 1]) { const pn = mesh(new THREE.BoxGeometry(2, 0.3, 16), panelMat); pn.position.x = s * 9; m.add(pn); }
  const dir = new THREE.Vector3(-0.5, -1, 0.3).normalize(), start = p.clone().addScaledVector(dir, -220);
  add(m);
  let t = 0;
  FX.push({
    update(dt) {
      t += dt; const k = Math.min(1, t / 2.2), e = k * k;
      m.position.lerpVectors(start, p, e); m.rotation.x += dt * 2; m.rotation.y += dt;
      for (let i = 0; i < 8; i++) fireFx.emit(m.position.x + rnd(4), m.position.y + rnd(4), m.position.z + rnd(4), rnd(3), rnd(3), rnd(3), COL.fire[i % 3], 0.6, 0);
      if (k < 1) return true;
      const n = damageAt(p, 20, 420, { power: 26, bias: { x: dir.x * 18, y: 10, z: dir.z * 18 } });
      dust(p, 300, 12, 16); sparks(p, 200, COL.fire, 28, 12); shake.v += 2; crash(3); shockwave(p, 30, 0xff9a3c);
      flash.position.copy(p).y += 8; flash.intensity = 12000;
      if (p.y < 1.5) decal(p.x, 0, p.z, 13);
      if (n > 60) toastFn('정거장 추락!!');
      return false;
    },
    dispose() { rem(m); },
  });
}

/* ---- 번개 폭풍 ---- */
const boltMat = basic({ color: new THREE.Color(3, 3.4, 4), toneMapped: false });
function storm(p) {
  const cloud = new THREE.Group();
  for (let i = 0; i < 10; i++) { const c = mesh(new THREE.IcosahedronGeometry(11 + Math.random() * 5, 1), std(0x37414b, { roughness: 1, flatShading: true }), false); c.position.set(rnd(20), rnd(2), rnd(20)); c.scale.y = 0.45; cloud.add(c); }
  cloud.position.set(p.x, p.y + 80, p.z); add(cloud);
  let t = 0, acc = 0;
  FX.push({
    update(dt) {
      t += dt; acc += dt;
      if (acc > 0.25 && t < 6) {
        acc = 0;
        const q = new THREE.Vector3(p.x + rnd(18), 0, p.z + rnd(18));
        const top = blocksNear(q, 4).sort((a, b) => b.y - a.y)[0]; if (top) q.y = top.y;
        const pts = [new THREE.Vector3(q.x + rnd(6), p.y + 78, q.z + rnd(6))];
        for (let i = 1; i < 8; i++) pts.push(new THREE.Vector3().lerpVectors(pts[0], q, i / 8).add(new THREE.Vector3(rnd(3), 0, rnd(3))));
        pts.push(q.clone());
        const b = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.35, 5), boltMat, false); add(b);
        let bt = 0; FX.push({ update(d2) { bt += d2; return bt < 0.2; }, dispose() { rem(b); b.geometry.dispose(); } });
        damageAt(q, 6, 260, { power: 6 }); sparks(q, 40, COL.cyan, 10, 10);
        flash.position.copy(q).y += 5; flash.intensity = 4000; noise(0.5, 1000, 'lowpass', 0.6);
      }
      return t < 7;
    },
    dispose() { rem(cloud); },
  });
  toastFn('번개 폭풍!');
}

/* ---- 거대 젤리 ---- */
const jellyMat = new THREE.MeshPhysicalMaterial({ color: 0xff5ca8, roughness: 0.1, transmission: 0, transparent: true, opacity: 0.8, clearcoat: 1 });
WARM.push(jellyMat);
function jelly(p) {
  const m = mesh(new THREE.BoxGeometry(9, 9, 9, 3, 3, 3), jellyMat);
  const [cx, cz] = camFlat(p);
  let t = 0, hops = 0, from = new THREE.Vector3(p.x, p.y + 70, p.z), to = p.clone();
  add(m);
  FX.push({
    update(dt) {
      t += dt;
      const k = Math.min(1, t / 0.7);
      m.position.lerpVectors(from, to, k); m.position.y += hops ? Math.sin(k * Math.PI) * 14 : 0;
      const squish = k > 0.85 ? 1 - (k - 0.85) * 3 : 1; m.scale.set(1 / squish, squish, 1 / squish); m.position.y += 4.5 * squish;
      if (k >= 1) {
        const n = damageAt(to, 9, 230, { power: 6, bias: { x: 0, y: -10, z: 0 } });
        dust(to, 50, 5, 5); shockwave(to, 12, 0xff5ca8); tone(220, 120, 0.3, 0.3); shake.v += 0.5;
        hops++; if (hops >= 4) return false;
        from = to.clone(); to = new THREE.Vector3(to.x - cx * 10 + rnd(4), to.y, to.z - cz * 10 + rnd(4));
        const top = blocksNear(to, 5).sort((a, b) => b.y - a.y)[0]; to.y = top ? top.y : 0;
        t = 0;
      }
      return true;
    },
    dispose() { rem(m); },
  });
}

/* ---- 모래폭풍 ---- */
const SAND = [C(0xd8b47a), C(0xc49a5c), C(0xe8cf9c)];
function sandstorm(p) {
  const snd = loop('wind');
  let t = 0, acc = 0;
  toastFn('모래폭풍!');
  FX.push({
    update(dt) {
      t += dt; acc += dt; snd.set(0.8); shake.v = Math.max(shake.v, 0.2);
      for (let i = 0; i < 40; i++) dustFx.emit(p.x + rnd(60), Math.random() * 30, p.z + rnd(60), 20 + rnd(4), rnd(2), rnd(4), SAND[i % 3], 2, 0);
      if (acc > 0.15) {
        acc = 0;
        for (const b of S.W.blocks) {
          if (b.state !== 0 || Math.hypot(b.x - p.x, b.z - p.z) > 55) continue;
          if (b.kind === 'glass') hurt(b, 3 + Math.random() * 4, 8, 2, rnd(3));
          else if (Math.random() < 0.06) hurt(b, 14, 6, 1, rnd(3));
        }
        forEachDyn(b => push(b, 22, 4, rnd(6), 0.15));
        knockTrees(p, 40, { x: 10, z: 0 });
      }
      return t < 9;
    },
    dispose() { snd.stop(); },
  });
}

/* ---- 눈사태 ---- */
const snowMat = std(0xf4f8fb, { roughness: 0.9, flatShading: true });
function avalanche(p) {
  const [cx, cz] = camFlat(p), dx = -cx, dz = -cz, rx = -dz, rz = dx;
  const start = new THREE.Vector3(p.x - dx * 110, 0, p.z - dz * 110), Wd = 170, H = 16;
  const m = new THREE.Group();
  for (let i = 0; i < 30; i++) { const s = mesh(new THREE.IcosahedronGeometry(6 + Math.random() * 5, 1), snowMat); s.position.set((i / 29 - 0.5) * Wd, Math.random() * 6 + 3, rnd(4)); m.add(s); }
  m.rotation.y = Math.atan2(dx, dz); add(m);
  const snd = loop('rumble');
  let t = 0, acc = 0; const dur = 220 / 26;
  FX.push({
    update(dt) {
      t += dt; acc += dt; snd.set(0.8); shake.v = Math.max(shake.v, 0.3);
      const s = 220 * Math.min(1, t / dur), fx = start.x + dx * s, fz = start.z + dz * s;
      m.position.set(fx, 0, fz); m.children.forEach((c, i) => { c.rotation.x += dt * 3; c.position.y = 4 + Math.abs(Math.sin(t * 4 + i)) * 4; });
      if (acc > 0.1) {
        acc = 0;
        for (const b of S.W.blocks) {
          if (b.state !== 0 || b.y > H) continue;
          const al = (b.x - fx) * dx + (b.z - fz) * dz;
          if (al < -7 || al > 4 || Math.abs((b.x - fx) * rx + (b.z - fz) * rz) > Wd / 2) continue;
          hurt(b, 22, dx * 12, 4, dz * 12);
        }
        forEachDyn(b => { const al = (b.x - fx) * dx + (b.z - fz) * dz; if (al > -9 && al < 5) push(b, dx * 28, 5, dz * 28, 0.1); });
        knockTrees(V.set(fx, 0, fz), 16, { x: dx * 10, z: dz * 10 });
        for (let i = 0; i < 25; i++) { const o = rnd(Wd / 2); dustFx.emit(fx + rx * o, Math.random() * 10, fz + rz * o, dx * 8, 3, dz * 8, COL.glass, 1.5, 0); }
      }
      return t < dur;
    },
    dispose() { snd.stop(); rem(m); },
  });
  toastFn('눈사태!');
}

/* ---------- 목록 ---------- */
export const MORE3 = [
  { id: 'duck', price: 600, name: '고무오리', hint: '거대 고무오리가 떨어져 통통 튀며 부숴', click: duck, icon: ic('<ellipse cx="18" cy="26" rx="14" ry="9" fill="#ffd21f" stroke="#1a1a1a" stroke-width="2"/><circle cx="27" cy="14" r="7" fill="#ffd21f" stroke="#1a1a1a" stroke-width="2"/><path d="M33 14l6 2-6 2z" fill="#ff7a1a"/><circle cx="29" cy="12" r="1.4"/>') },
  { id: 'pinball', price: 1100, name: '핀볼', hint: '쇠구슬 핀볼이 엄청 튕기며 굴러가', click: pinball, icon: ic('<circle cx="20" cy="20" r="14" fill="#e6e9ee" stroke="#1a1a1a" stroke-width="2"/><circle cx="15" cy="15" r="4" fill="#fff"/>') },
  { id: 'flick', price: 1400, name: '손가락 튕기기', hint: '클릭한 곳을 손가락으로 딱! 튕겨서 멀리 날려', click: flick, icon: ic('<rect x="4" y="15" width="26" height="10" rx="5" fill="#f2c7a5" stroke="#1a1a1a" stroke-width="2"/><path d="M33 12l4-3M34 20h5M33 28l4 3" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round"/>') },
  { id: 'fan', price: 1800, name: '돌풍 부채', hint: '누르고 있으면 부채질로 파편을 날리고 유리를 깨', hold: fanW, update: fanW.update, deselect: fanW.up, icon: ic('<path d="M20 36L4 10a20 20 0 0 1 32 0z" fill="#f5e1b8" stroke="#1a1a1a" stroke-width="2"/><path d="M20 36L12 8M20 36V6M20 36l8-28" stroke="#c9a46a" stroke-width="1.6"/>') },
  { id: 'goat', price: 2200, name: '박치기 염소', hint: '거대 염소가 달려와 박치기로 뚫고 지나가', click: goat, icon: ic('<rect x="6" y="16" width="22" height="12" rx="3" fill="#f0ece2" stroke="#1a1a1a" stroke-width="2"/><rect x="26" y="10" width="10" height="10" rx="2" fill="#f0ece2" stroke="#1a1a1a" stroke-width="2"/><path d="M28 10c-2-5 3-7 5-4M34 10c1-5 5-4 4 0" fill="none" stroke="#6b5a45" stroke-width="2.4"/>') },
  { id: 'yoyo', price: 2600, name: '거대 요요', hint: '요요가 세 번 오르내리며 같은 자리를 내리찍어', click: yoyo, icon: ic('<path d="M20 2v16" stroke="#1a1a1a" stroke-width="2"/><circle cx="20" cy="27" r="11" fill="#e53935" stroke="#1a1a1a" stroke-width="2"/><circle cx="20" cy="27" r="3" fill="#1a1a1a"/>') },
  { id: 'piano', price: 3200, name: '피아노 낙하', hint: '하늘에서 그랜드 피아노가 떨어져 (화음 포함)', click: piano, icon: ic('<rect x="5" y="10" width="30" height="20" rx="3" fill="#111" stroke="#555" stroke-width="2"/><rect x="7" y="22" width="26" height="6" fill="#fafafa"/><path d="M11 22v4M15 22v4M21 22v4M25 22v4M29 22v4" stroke="#111" stroke-width="2"/>') },
  { id: 'water', price: 3600, name: '소방 물대포', hint: '누르고 있으면 물대포가 파편을 밀어내고 약한 벽을 부숴', hold: waterHold, update: waterHold.update, deselect: water.up, icon: ic('<rect x="3" y="18" width="16" height="8" rx="2" fill="#d62828" stroke="#1a1a1a" stroke-width="2"/><path d="M19 22c6 0 10-6 18-8M19 22c6 0 12 2 18 6" fill="none" stroke="#5fb6f5" stroke-width="3" stroke-linecap="round"/>') },
  { id: 'bubbles', price: 3800, name: '비눗방울', hint: '비눗방울이 블록을 감싸 하늘로 띄웠다가 터져', click: bubbles, icon: ic('<circle cx="16" cy="22" r="10" fill="#bfe9ff" fill-opacity=".5" stroke="#5fb6f5" stroke-width="2"/><circle cx="28" cy="12" r="6" fill="#bfe9ff" fill-opacity=".5" stroke="#5fb6f5" stroke-width="2"/><circle cx="13" cy="18" r="2" fill="#fff"/>') },
  { id: 'frog', price: 4400, name: '개구리 혀', hint: '거대 개구리가 혀로 건물을 뜯어 낚아채', click: frog, icon: ic('<ellipse cx="14" cy="24" rx="11" ry="8" fill="#4caf50" stroke="#1a1a1a" stroke-width="2"/><circle cx="9" cy="16" r="3" fill="#fff" stroke="#1a1a1a"/><circle cx="18" cy="16" r="3" fill="#fff" stroke="#1a1a1a"/><path d="M24 24h12" stroke="#ff6f91" stroke-width="3" stroke-linecap="round"/><circle cx="36" cy="24" r="3" fill="#ff6f91"/>') },
  { id: 'top', price: 5200, name: '거대 팽이', hint: '거대 팽이가 7초 동안 돌아다니며 갈아버려', click: spinTop, icon: ic('<path d="M8 16h24L20 36z" fill="#2f7dd1" stroke="#1a1a1a" stroke-width="2"/><rect x="8" y="11" width="24" height="5" fill="#ffd400" stroke="#1a1a1a" stroke-width="2"/><rect x="18" y="4" width="4" height="7" fill="#ddd"/>') },
  { id: 'jelly', price: 7500, name: '거대 젤리', hint: '말랑한 젤리가 네 번 통통 튀며 짓눌러', click: jelly, icon: ic('<rect x="8" y="10" width="24" height="24" rx="5" fill="#ff5ca8" fill-opacity=".85" stroke="#1a1a1a" stroke-width="2"/><circle cx="15" cy="16" r="2.5" fill="#fff" opacity=".7"/>') },
  { id: 'robot', price: 9500, name: '로봇 주먹', hint: '하늘에서 거대 로봇 주먹이 두 번 내리꽂혀', click: robotPunch, icon: ic('<rect x="8" y="18" width="24" height="18" rx="3" fill="#9aa3ab" stroke="#1a1a1a" stroke-width="2"/><rect x="15" y="2" width="10" height="16" fill="#9aa3ab" stroke="#1a1a1a" stroke-width="2"/><rect x="14" y="13" width="12" height="4" fill="#d62828"/>') },
  { id: 'march', price: 11000, name: '공룡 행진', hint: '공룡이 여섯 걸음 쿵쿵 밟고 지나가', click: dinoMarch, icon: ic('<ellipse cx="11" cy="28" rx="6" ry="8" fill="#5a8f3c" stroke="#1a1a1a" stroke-width="2"/><ellipse cx="28" cy="13" rx="6" ry="8" fill="#5a8f3c" stroke="#1a1a1a" stroke-width="2"/>') },
  { id: 'storm', price: 12500, name: '번개 폭풍', hint: '먹구름이 7초 동안 번개를 마구 내리꽂아', click: storm, icon: ic('<path d="M7 16a7 7 0 0 1 7-8 8 8 0 0 1 15 3 5 5 0 0 1-1 10H9a5 5 0 0 1-2-5z" fill="#37414b" stroke="#1a1a1a" stroke-width="2"/><path d="M18 22l-4 8h5l-3 8 9-11h-5l3-5z" fill="#ffe14d"/>') },
  { id: 'spikes', price: 14000, name: '지각 융기', hint: '땅에서 바위 가시가 솟아 건물을 밑에서부터 뚫어', click: spikes, icon: ic('<path d="M4 36l6-18 5 18zM13 36l7-30 7 30zM24 36l6-20 6 20z" fill="#6d5845" stroke="#1a1a1a" stroke-width="2" stroke-linejoin="round"/>') },
  { id: 'sandstorm', price: 16500, name: '모래폭풍', hint: '9초 동안 모래폭풍이 불어 유리를 다 깨고 건물을 깎아', click: sandstorm, icon: ic('<path d="M4 12h20a4 4 0 1 0-4-4M4 20h28a4 4 0 1 1-4 4M4 28h16" fill="none" stroke="#c49a5c" stroke-width="3.2" stroke-linecap="round"/>') },
  { id: 'avalanche', price: 20000, name: '눈사태', hint: '카메라 쪽에서 거대한 눈덩이가 굴러와 휩쓸어', click: avalanche, icon: ic('<path d="M2 34l14-24 6 10 4-6 12 20z" fill="#f4f8fb" stroke="#1a1a1a" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="30" r="4" fill="#dce8f0"/>') },
  { id: 'grid', price: 22500, name: '레이저 그리드', hint: '빨간 레이저 다섯 줄이 쓸고 지나가며 녹여버려', click: laserGrid, icon: ic('<path d="M8 4v32M16 4v32M24 4v32M32 4v32" stroke="#ff4d4d" stroke-width="3"/><path d="M8 4v32M16 4v32M24 4v32M32 4v32" stroke="#fff" stroke-width="1"/>') },
  { id: 'station', price: 30000, name: '정거장 추락', hint: '우주 정거장이 불타며 추락해 엄청난 구덩이를 만들어', click: satellite, icon: ic('<rect x="15" y="14" width="10" height="12" rx="2" fill="#cfd6dd" stroke="#1a1a1a" stroke-width="2"/><rect x="2" y="17" width="12" height="6" fill="#1f3a7a" stroke="#1a1a1a" stroke-width="1.5"/><rect x="26" y="17" width="12" height="6" fill="#1f3a7a" stroke="#1a1a1a" stroke-width="1.5"/><path d="M25 26l8 10" stroke="#ff8a1f" stroke-width="3"/>') },
];
