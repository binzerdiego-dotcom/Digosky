/* Zu Fuss: einfache Platzhalter-Figur (runde Formen) mit Laufen, Sprinten, Springen und Verfolgerkamera.
   Die richtige Spielfigur kommt in Prompt 13, das Aktionssystem für Tasten in Prompt 02. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { down, axis, mouse } from '../core/input.js';
import { toLocal, wpos } from '../core/origin.js';
import { camera } from '../render/renderer.js';

const WALK = 4.4, SPRINT = 8.5, ACC = 14, AIR_ACC = 3, GRAV = 18, JUMP = 6.6;
const tmp = new THREE.Vector3();

function buildFigure() {
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.4 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x5ad1ff, roughness: 0.15, metalness: 0.3, emissive: 0x0d3a52 });
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  add(new THREE.CapsuleGeometry(0.34, 0.5, 6, 16), suit, 0, 1.05, 0);                    // Rumpf
  add(new THREE.TorusGeometry(0.3, 0.06, 8, 24).rotateX(Math.PI / 2), accent, 0, 0.92, 0); // Gürtel
  const head = add(new THREE.SphereGeometry(0.3, 24, 16), suit, 0, 1.68, 0);              // Helm
  add(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(Math.PI / 2), visor, 0, 0, 0.14, head).scale.set(1, 0.8, 0.7);
  add(new RoundedBoxGeometry(0.46, 0.56, 0.24, 3, 0.09), accent, 0, 1.15, -0.3);           // Rucksack
  const limb = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10).translate(0, -l / 2 - r * 0.5, 0);
  const mkJoint = (x, y, geo, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(geo, mat, 0, 0, 0, p); return p; };
  const armL = mkJoint(0.44, 1.38, limb(0.1, 0.5), suit), armR = mkJoint(-0.44, 1.38, limb(0.1, 0.5), suit);
  const legL = mkJoint(0.16, 0.78, limb(0.12, 0.5), dark), legR = mkJoint(-0.16, 0.78, limb(0.12, 0.5), dark);
  return { g, armL, armR, legL, legR };
}

export function createFoot(scene, terrainRef) {
  const fig = buildFigure();
  scene.add(fig.g);
  const p = {
    wp: wpos(0, 0, 0), vx: 0, vy: 0, vz: 0,
    yaw: 0,                       // Blickrichtung der Figur
    camYaw: 0, camPitch: 0.25, camDist: 6,
    grounded: true, phase: 0, speed: 0,
  };
  const ter = () => terrainRef.current;

  function placeAt(x, z, yaw = 0) {
    p.wp.x = x; p.wp.z = z; p.wp.y = ter().heightAt(x, z);
    p.vx = p.vy = p.vz = 0; p.yaw = yaw; p.camYaw = yaw + Math.PI; p.grounded = true;   // Kamera hinter der Figur
  }

  function fixed(dt) {
    const f = axis('KeyS', 'KeyW'), s = axis('KeyA', 'KeyD');
    const sprint = down('ShiftLeft') || down('ShiftRight');
    let tx = 0, tz = 0;
    if (f || s) {
      const L = Math.hypot(f, s), sp = (sprint && f >= 0 ? SPRINT : WALK) / L;
      // vorwärts = weg von der Kamera (-sin, -cos), rechts = (cos, -sin)
      const sy = Math.sin(p.camYaw), cy = Math.cos(p.camYaw);
      tx = (-sy * f + cy * s) * sp; tz = (-cy * f - sy * s) * sp;
    }
    const k = Math.min(1, (p.grounded ? ACC : AIR_ACC) * dt);
    p.vx += (tx - p.vx) * k;
    p.vz += (tz - p.vz) * k;
    if (p.grounded && down('Space')) { p.vy = JUMP; p.grounded = false; }
    p.vy -= GRAV * dt;
    p.wp.x += p.vx * dt; p.wp.z += p.vz * dt; p.wp.y += p.vy * dt;
    const h = ter().heightAt(p.wp.x, p.wp.z);
    if (p.wp.y <= h) { p.wp.y = h; p.vy = Math.max(0, p.vy); p.grounded = true; }
    else if (p.wp.y > h + 0.25) p.grounded = false;
    else if (p.vy <= 0) { p.wp.y = h; p.vy = 0; p.grounded = true; }   // Hang hinunter: am Boden bleiben
    p.speed = Math.hypot(p.vx, p.vz);
    if (p.speed > 0.3) {
      const want = Math.atan2(p.vx, p.vz);
      let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += d * Math.min(1, dt * 12);
    }
  }

  function frame(dt) {
    const m = mouse();
    p.camYaw -= m.dx * 0.0024;
    p.camPitch = Math.max(-0.5, Math.min(1.25, p.camPitch + m.dy * 0.0022));
    p.camDist = Math.max(2.5, Math.min(14, p.camDist * (1 + m.wheel * 0.1)));
    // Figur zeichnen
    toLocal(p.wp, fig.g.position);
    fig.g.rotation.y = p.yaw;
    p.phase += dt * (p.grounded ? p.speed * 1.9 : 0);
    const sw = Math.sin(p.phase) * Math.min(1, p.speed / 4) * 0.7;
    fig.legL.rotation.x = sw; fig.legR.rotation.x = -sw; fig.armL.rotation.x = -sw * 0.8; fig.armR.rotation.x = sw * 0.8;
    if (!p.grounded) { fig.legL.rotation.x = 0.4; fig.legR.rotation.x = -0.2; }
    // Verfolgerkamera
    const cp = Math.cos(p.camPitch);
    tmp.set(Math.sin(p.camYaw) * cp, Math.sin(p.camPitch), Math.cos(p.camYaw) * cp).multiplyScalar(p.camDist);
    const target = fig.g.position.clone(); target.y += 1.5;
    camera.position.copy(target).add(tmp);
    const gh = ter().heightAt(p.wp.x + tmp.x, p.wp.z + tmp.z) - (p.wp.y - fig.g.position.y) + 0.4;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.lookAt(target);
  }

  return {
    p, fig,
    show(v) { fig.g.visible = v; },
    placeAt, fixed, frame,
    focus: () => p.wp,
    serialize: () => ({ x: p.wp.x, y: p.wp.y, z: p.wp.z, yaw: p.yaw, camYaw: p.camYaw, camPitch: p.camPitch, camDist: p.camDist }),
    restore(d) {
      Object.assign(p, { yaw: d.yaw || 0, camYaw: d.camYaw ?? (d.yaw || 0) + Math.PI, camPitch: d.camPitch ?? 0.25, camDist: d.camDist ?? 6, vx: 0, vy: 0, vz: 0 });
      p.wp.x = d.x; p.wp.z = d.z;
      const h = ter().heightAt(d.x, d.z);
      p.wp.y = Math.max(h, d.y ?? h);     // nie im Boden starten
      p.grounded = p.wp.y <= h + 0.05;
    },
  };
}
