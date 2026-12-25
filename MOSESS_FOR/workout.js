// 운동 게임 허브 + 4개 모드: 과일 닌자 / 몬스터 보스전 / 동작 미션(전신 인식) / 리듬터치
import { W, H, hitScreen, textW, img, sprite, fx, mascot, rr, text, shadowText, sfx, tone, burst, floatText, star, rand, randInt, clamp, shuffle } from './core.js';
import { input } from './hand.js';
import { pose, initPose, joint, visible, drawSkeleton } from './pose.js';
import { Button, updateButtons, drawButton, pickHint } from './ui.js';
import { gameShell } from './touch.js';
import { setBodyMode } from './body.js';
import { Music } from './music.js';
import { loadScores, saveRecord } from './scores.js';

// ───────────────────────── 공용: 손 움직임(속도·궤적) ─────────────────────────
const tnow = () => performance.now() / 1000;
const hist = new Map(), trails = new Map();
function resetMotion() { hist.clear(); trails.clear(); }
function motion() {
  const t = tnow(), out = [];
  for (const h of input.hands) {
    let q = hist.get(h.id); if (!q) { q = []; hist.set(h.id, q); }
    const prev = q.length ? q[q.length - 1] : null;
    q.push({ t, x: h.x, y: h.y });
    while (q.length > 2 && t - q[0].t > 0.12) q.shift();
    const a = q[0], dtv = Math.max(t - a.t, 1e-3);
    const vx = (h.x - a.x) / dtv, vy = (h.y - a.y) / dtv;
    out.push({ h, x: h.x, y: h.y, px: prev ? prev.x : h.x, py: prev ? prev.y : h.y, vx, vy, speed: Math.hypot(vx, vy) });
    let tr = trails.get(h.id); if (!tr) { tr = []; trails.set(h.id, tr); }
    tr.push({ x: h.x, y: h.y, t }); while (tr.length && t - tr[0].t > 0.22) tr.shift();
  }
  for (const id of [...hist.keys()]) if (!input.hands.some(h => h.id === id)) { hist.delete(id); trails.delete(id); }
  return out;
}
function drawTrails(g, rgb = '170,225,255') {
  const t = tnow();
  g.save(); g.lineCap = 'round';
  for (const tr of trails.values()) for (let i = 1; i < tr.length; i++) {
    const a = tr[i - 1], b = tr[i], k = Math.max(0, 1 - (t - b.t) / 0.22);
    g.strokeStyle = `rgba(${rgb},${k * 0.9})`; g.lineWidth = 6 + k * 20; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  g.restore();
}
const segDist = (px, py, x, y, cx, cy) => {
  const dx = x - px, dy = y - py, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((cx - px) * dx + (cy - py) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px + dx * t - cx, py + dy * t - cy);
};

// ───────────────────────── 운동 모드 선택 화면 ─────────────────────────
// ───────────────────────── 1. 과일 닌자 ─────────────────────────
// 과일 9종: 앞의 3종은 처음부터, 스테이지가 올라가면 새 과일이 하나씩 추가됨. h = 화면에 그리는 높이, r = 베기 판정 반지름, ph = 조각 높이
const FRUIT = {
  apple: { img: 'obj_apple', pieces: ['obj_apple_half', 'obj_apple_half'], juice: '#ff4d4d', h: 168, r: 80, ph: 130 },
  kiwi: { img: 'obj_kiwi', pieces: ['obj_kiwi_half', 'obj_kiwi_half'], juice: '#9be26b', h: 160, r: 76, ph: 120 },
  orange: { img: 'obj_orange', pieces: ['obj_orange_slice', 'obj_orange_slice'], juice: '#ffa94d', h: 160, r: 76, ph: 120 },
  strawberry: { img: 'fruit_strawberry', pieces: ['fruit_strawberry_cut', 'fruit_strawberry_piece'], juice: '#ff4d4d', h: 170, r: 72, ph: 130 },
  grape: { img: 'fruit_grape', pieces: ['fruit_grape_cut', 'fruit_grape_piece'], juice: '#9b59d0', h: 190, r: 78, ph: 130 },
  watermelon: { img: 'fruit_watermelon', pieces: ['fruit_watermelon_cut', 'fruit_watermelon_piece'], juice: '#ff4d6d', h: 200, r: 90, ph: 150 },
  pineapple: { img: 'fruit_pineapple', pieces: ['fruit_pineapple_cut', 'fruit_pineapple_piece'], juice: '#ffd43b', h: 210, r: 84, ph: 140 },
  blueberry: { img: 'fruit_blueberry', pieces: ['fruit_blueberry_cut', 'fruit_blueberry_piece'], juice: '#4d7cff', h: 170, r: 70, ph: 120 },
  pomegranate: { img: 'fruit_pomegranate', pieces: ['fruit_pomegranate_cut', 'fruit_pomegranate_piece'], juice: '#e03131', h: 180, r: 78, ph: 130 },
};
const FRUIT_ORDER = ['apple', 'kiwi', 'orange', 'strawberry', 'grape', 'watermelon', 'pineapple', 'blueberry', 'pomegranate'];
const G = 1500;
const MON = ['slime', 'slime2', 'goblin', 'skeleton', 'bat', 'spider', 'ghost', 'lich', 'mimic', 'golem'];
// 검 6종: 칼끝(tip)·손잡이(grip) 위치, 향하는 각도(phi), 화면에 맞추는 크기(scale)는 그림에서 계산한 값
const SWORDS = {
  hero: { name: '용사의 검', kind: 'hero', img: 'sword_hero', tip: [301, 7], grip: [71, 393], phi: -1.034, scale: 0.58, glow: 'rgba(255,224,130,.9)', trail: '255,236,170', spark: '#ffe9a6', bar: '#ffd54f' },
  soul: { name: '영혼의 검', kind: 'soul', img: 'sword_soul', tip: [280, 10], grip: [57, 414], phi: -1.066, scale: 0.565, glow: 'rgba(90,200,255,.95)', trail: '120,210,255', spark: '#9be7ff', bar: '#4fc3f7' },
  fire: { name: '불의 검', kind: 'fire', img: 'sword_fire', tip: [335, 5], grip: [70, 418], phi: -1.001, scale: 0.532, glow: 'rgba(255,120,50,.95)', trail: '255,140,60', spark: '#ffb347', bar: '#ff7043' },
  chaos: { name: '혼돈의 검', kind: 'chaos', img: 'sword_chaos', tip: [298, 26], grip: [72, 401], phi: -1.029, scale: 0.595, glow: 'rgba(190,100,255,.95)', trail: '200,120,255', spark: '#d9a7ff', bar: '#ab47bc' },
  demon: { name: '악마의 검', kind: 'demon', img: 'sword_demon', tip: [318, 14], grip: [65, 404], phi: -0.994, scale: 0.561, glow: 'rgba(150,50,200,.95)', trail: '130,60,190', spark: '#ff4d6d', bar: '#8e24aa' },
  angel: { name: '천사의 검', kind: 'angel', img: 'sword_angel', tip: [307, 6], grip: [76, 416], phi: -1.056, scale: 0.554, glow: 'rgba(255,230,120,.95)', trail: '255,240,170', spark: '#fff6b0', bar: '#ffd740' },
};
const SWORD_ORDER = ['hero', 'soul', 'fire', 'chaos', 'demon', 'angel']; // 마지막 단계는 천사의 검
// 이만큼 처치하면 다음 검으로 바뀜 (과일 닌자는 벤 과일 수, 몬스터전은 쓰러뜨린 몬스터 수. 보스는 제외)
// (과일 닌자도 20스테이지라 몬스터전처럼 단계 사이가 넓음)
const NINJA_STEPS = [0, 25, 80, 170, 300, 480], BATTLE_STEPS = [0, 20, 60, 130, 240, 400];
function swordIndex(sc) { const steps = sc.steps || NINJA_STEPS, kills = sc.kills || 0; let i = 0; steps.forEach((s, j) => { if (kills >= s) i = j; }); return i; }
const swordTier = (sc) => SWORD_ORDER[swordIndex(sc)];
// 전신 모드에서는 멀리 서 있어 화면 속 몸이 작으므로 칼을 15% 길게
const swScale = (sw) => sw.scale * (input.bodyMode ? 1.15 : 1);
// 칼 손잡이 위치: 전신 모드는 주먹(손목보다 조금 앞), 그 밖에는 손 위치 그대로
const gripOf = (h) => (h.fistX !== undefined && input.bodyMode ? { x: h.fistX, y: h.fistY } : { x: h.x, y: h.y });
// 칼 방향 (화면 각도, 0 = 오른쪽, +π/2 = 아래)
//  전신 모드: 어깨 → 주먹 방향 = 팔 전체의 연장선. 팔을 옆으로 휘두르면 칼도 옆을 향해 몬스터 높이를 쓸고 지나감.
//            단, 30도보다 더 아래를 향하면(팔을 늘어뜨림) 그 손 쪽 바깥으로 30도 아래까지만 내림 (바닥을 향해 쓸모없이 서지 않게)
//  손 인식 모드: 손목 → 손가락 방향. 아래를 향하면 위로 세움 (예전 그대로)
function bladeDir(h) {
  const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a)), DOWN = 0.5;
  if (input.bodyMode && h.reachAng !== undefined) {
    let th = norm(h.reachAng);
    if (th > DOWN && th < Math.PI - DOWN) { const right = Math.abs(Math.cos(th)) > 0.25 ? Math.cos(th) > 0 : h.id === 'bR'; th = right ? DOWN : Math.PI - DOWN; }
    return th;
  }
  if (h.armAng === undefined) return undefined;
  let th = norm(h.armAng); if (th > 0.05 && th < Math.PI - 0.05) th = -Math.PI / 2 + ((h.id === 'bL' || h.label === 'Left') ? -0.3 : 0.3);
  return th;
}
// 칼은 손잡이를 주먹에 맞추고 위 방향으로 뻗으며, 휘두르는 반대쪽으로 살짝 기울어짐(관성). 칼끝 위치도 계산
function knifeUpdate(sc, m, dt) {
  if (sc.aura) return handUpdate(sc, m, dt); // 과일 닌자: 칼 없이 손(주먹) 위치가 베는 지점
  const sw = SWORDS[swordTier(sc)], gp = gripOf(m.h), SC = swScale(sw);
  let k = sc.knife.get(m.h.id); const isNew = !k;
  if (isNew) { k = { ang: 0, base: 0, tx: 0, ty: 0, ptx: 0, pty: 0, gx: gp.x, gy: gp.y, speed: 0 }; sc.knife.set(m.h.id, k); }
  // 칼의 기본 방향은 bladeDir 참고. 마우스는 예전처럼 기본 각도.
  { const th = bladeDir(m.h); let want = 0;
    if (th !== undefined) want = th - sw.phi;
    let d = (want - k.base) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    if (isNew) { k.base = want; k.bav = 0; } else { k.bav = (k.bav || 0) + (70 * d - 11 * (k.bav || 0)) * dt; k.base += k.bav * dt; } } // 2차 시스템: 관성(무게)이 있어 늦게 따라오고 살짝 출렁임
  // 칼날은 손잡이에 달린 흔들이처럼 움직임: 손이 가속하는 순간에 비로소 뒤로 처지고, 멈추면 출렁이며 돌아옴 (처음부터 꺾여 있지 않음)
  { const bc = Math.cos(k.base), bs = Math.sin(k.base), ix = (sw.tip[0] - sw.grip[0]) * SC, iy = (sw.tip[1] - sw.grip[1]) * SC, rx0 = ix * bc - iy * bs, ry0 = ix * bs + iy * bc, L0 = Math.hypot(rx0, ry0) || 1, px = -ry0 / L0, py = rx0 / L0, d = Math.max(dt, 1 / 120);
    if (isNew) { k.av = 0; k.pvx = m.vx; k.pvy = m.vy; k.ax = 0; k.ay = 0; }
    const dead = (v) => (Math.abs(v) < 3500 ? 0 : v - Math.sign(v) * 3500); // 손 떨림(작은 가속도)은 칼날을 흔들지 않게 무시
    k.ax += (dead(clamp((m.vx - k.pvx) / d, -60000, 60000)) - k.ax) * Math.min(1, dt * 9); k.ay += (dead(clamp((m.vy - k.pvy) / d, -60000, 60000)) - k.ay) * Math.min(1, dt * 9);
    k.pvx = m.vx; k.pvy = m.vy;
    const ap = k.ax * px + k.ay * py, vp0 = m.vx * px + m.vy * py, vp = Math.abs(vp0) < 200 ? 0 : vp0 - Math.sign(vp0) * 200;  // 칼과 수직인 방향의 가속도·속도
    // 스냅: 빠르게 휘두르다 속도가 확 줄어드는 순간, 칼이 관성으로 휘두른 방향으로 꺾여 나감 (채찍처럼: 가속 땐 뒤로 처지고, 멈출 때 앞으로 튕김)
    k.snapCd = Math.max(0, (k.snapCd || 0) - dt);
    if (m.speed < 400) k.peak = 0;
    else if (m.speed >= (k.peak || 0)) { k.peak = m.speed; k.peakVp = vp0; }
    else if (k.peak > 1100 && m.speed < k.peak * 0.55 && k.snapCd <= 0) {
      k.av += (Math.sign(k.peakVp) || 1) * clamp(k.peak / 1000 * 6, 5, 12); k.snapCd = 0.35; k.peak = 0;
      burst(k.tx, k.ty, sw.spark, 8, 380); // 꺾이는 순간 불꽃
    }
    const steps = Math.max(1, Math.ceil(dt / 0.016)), h = dt / steps;
    for (let i = 0; i < steps; i++) { k.av += (-140 * k.ang - 7 * k.av - 0.0055 * ap - 0.0105 * vp) * h; k.ang += k.av * h; if (Math.abs(k.ang) > 1.0) { k.ang = Math.sign(k.ang) * 1.0; k.av *= 0.3; } } }
  const tot = k.base + k.ang, c = Math.cos(tot), s = Math.sin(tot), rx = (sw.tip[0] - sw.grip[0]) * SC, ry = (sw.tip[1] - sw.grip[1]) * SC;
  const nx = gp.x + rx * c - ry * s, ny = gp.y + rx * s + ry * c;
  k.ptx = isNew ? nx : k.tx; k.pty = isNew ? ny : k.ty; k.pgx = isNew ? gp.x : k.gx; k.pgy = isNew ? gp.y : k.gy; k.tx = nx; k.ty = ny; k.gx = gp.x; k.gy = gp.y; k.wx = m.x; k.wy = m.y; // wx,wy: 손목(손잡이 뒤)
  { const tsp = isNew ? 0 : Math.hypot(k.tx - k.ptx, k.ty - k.pty) / Math.max(dt, 1 / 120); k.tsp = (k.tsp || 0) + (tsp - (k.tsp || 0)) * Math.min(1, dt * 14); }
  k.speed = Math.max(m.speed, Math.min(k.tsp, 5000) * 0.9); // 손 속도(0.12초 평균)와 칼끝 속도 중 큰 쪽: 손목을 꺾어 휘둘러도 맞음
  k.whoosh = (k.whoosh || 0) - dt; if (k.speed > 650 && k.whoosh <= 0) { sfx.swordSwing(sw.kind, k.speed); k.whoosh = (sw.kind === 'hero' || sw.kind === 'fire') ? 0.22 : 0.5; } // 검마다 다른 휘두르는 소리
  k.fxT = (k.fxT || 0) - dt; if (k.speed > 900 && k.fxT <= 0) { k.fxT = 0.06; burst(k.tx, k.ty, sw.spark, 2, 140); } // 휘두르면 검 색깔 불꽃이 튐
  const tr = trails.get(m.h.id); if (tr && tr.length) { tr[tr.length - 1].x = k.tx; tr[tr.length - 1].y = k.ty; } // 궤적은 칼끝 기준
  return k;
}
// 충분히 빠르게 휘두를 때, 칼날 몸통 또는 칼끝이 지나간 길이 (cx,cy) 반지름 r 원에 닿는가
const bladeOverlap = (k, cx, cy, r) => {
  const jump = Math.hypot(k.tx - k.ptx, k.ty - k.pty); if (jump >= 1100) return false; // 순간이동(인식 튐)은 무시
  r += Math.min(40, jump * 0.12); // 빠를수록 판정을 조금 넉넉하게 (카메라가 프레임 사이를 못 보는 만큼)
  if (segDist(k.ptx, k.pty, k.tx, k.ty, cx, cy) < r || segDist(k.gx, k.gy, k.tx, k.ty, cx, cy) < r) return true;
  if (k.wx !== undefined && segDist(k.wx, k.wy, k.gx, k.gy, cx, cy) < r) return true; // 손목~주먹(손잡이) 부분도 맞는 범위
  if (k.pgx === undefined) return false;
  for (const q of [0.25, 0.5, 0.75]) { // 직전 위치 → 지금 위치 사이에서 칼날이 지나간 중간 모습들도 검사
    const gx = k.pgx + (k.gx - k.pgx) * q, gy = k.pgy + (k.gy - k.pgy) * q, tx = k.ptx + (k.tx - k.ptx) * q, ty = k.pty + (k.ty - k.pty) * q;
    if (segDist(gx, gy, tx, ty, cx, cy) < r) return true;
  }
  return false;
};
const bladeHits = (k, cx, cy, r) => k.speed > 600 && bladeOverlap(k, cx, cy, r);
// 손잡이를 쥔 장갑: 칼과 같은 방향으로 놓여, 내 손이 칼을 쥐고 있다는 것을 분명히 보여 줌
function drawGlove(g, sw) {
  const a = sw.phi, ax = Math.cos(a), ay = Math.sin(a), px = -ay, py = ax; // 칼 축 방향, 수직 방향
  g.save(); g.shadowBlur = 0; g.lineJoin = 'round'; g.lineCap = 'round';
  const body = '#ffd84a', line = '#7a3b12';
  g.fillStyle = body; g.strokeStyle = line; g.lineWidth = 6;
  g.beginPath(); g.ellipse(0, 0, 26, 36, a, 0, 7); g.fill(); g.stroke();                         // 손바닥
  for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(px * i * 22 + ax * 9, py * i * 22 + ay * 9, 13, 0, 7); g.fillStyle = body; g.fill(); g.stroke(); } // 손가락 마디
  g.beginPath(); g.ellipse(-ax * 18 + px * 30, -ay * 18 + py * 30, 12, 9, a + 0.6, 0, 7); g.fillStyle = body; g.fill(); g.stroke(); // 엄지
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 5; g.beginPath(); g.arc(-ax * 6 - px * 10, -ay * 6 - py * 10, 9, Math.PI * 1.1, Math.PI * 1.7); g.stroke(); // 반짝임
  g.restore();
}
// ───────── 과일 닌자: 칼 대신 손 + 잔상 + 단계별 오라 ─────────
// 칼 6단계 → 오라 6단계. 오라는 손(전신 모드는 주먹)을 따라다니고, 휘두른 길을 따라 빛 잔상이 남음. 과일을 벨수록 단계가 올라감.
const AURA_NAMES = ['기본 오라', '영혼의 오라', '불꽃 오라', '혼돈의 오라', '악마의 오라', '천사의 오라'];
const auraRgb = (key) => key === 'hero' ? '235,240,255' : SWORDS[key].trail; // 1단계(기본 오라)는 장식 없는 흰빛
const AURA_LIFE = 0.6; // 잔상이 남는 시간(초)
const auraScale = (sc) => sc.auraScale || 1; // 마법사는 오라·빛 띠·베는 범위가 더 큼
const auraHitR = (sc) => (50 + swordIndex(sc) * 12) * auraScale(sc); // 손 주변 베는 범위(px): 단계가 오를수록 넓어짐
function handUpdate(sc, m, dt) {
  const sw = SWORDS[swordTier(sc)], gp = gripOf(m.h);
  let k = sc.knife.get(m.h.id); const isNew = !k;
  if (isNew) { k = { ang: 0, base: 0, tx: gp.x, ty: gp.y, gx: gp.x, gy: gp.y, speed: 0 }; sc.knife.set(m.h.id, k); }
  k.ptx = k.tx; k.pty = k.ty; k.pgx = k.gx; k.pgy = k.gy; k.tx = k.gx = k.wx = gp.x; k.ty = k.gy = k.wy = gp.y;
  { const tsp = isNew ? 0 : Math.hypot(k.tx - k.ptx, k.ty - k.pty) / Math.max(dt, 1 / 120); k.tsp = (k.tsp || 0) + (tsp - (k.tsp || 0)) * Math.min(1, dt * 14); }
  k.speed = Math.max(m.speed, Math.min(k.tsp, 5000) * 0.9);
  k.whoosh = (k.whoosh || 0) - dt; if (k.speed > 650 && k.whoosh <= 0) { sfx.swordSwing(sw.kind, k.speed); k.whoosh = (sw.kind === 'hero' || sw.kind === 'fire') ? 0.22 : 0.5; }
  k.fxT = (k.fxT || 0) - dt; if (k.speed > 900 && k.fxT <= 0) { k.fxT = 0.06; burst(k.tx, k.ty, sw.spark, 2, 140); }
  // 잔상 기록
  sc.auraTrail = sc.auraTrail || new Map(); let tr = sc.auraTrail.get(m.h.id); if (!tr) { tr = []; sc.auraTrail.set(m.h.id, tr); }
  const t = tnow(); tr.push({ x: gp.x, y: gp.y, t }); while (tr.length && t - tr[0].t > AURA_LIFE) tr.shift();
  return k;
}
const posAt = (tr, tt) => { for (let i = tr.length - 1; i >= 0; i--) if (tr[i].t <= tt) return tr[i]; return tr[0]; };
function drawAuras(g, sc) {
  const tier = swordIndex(sc), sw = SWORDS[SWORD_ORDER[tier]], t = tnow(), c = auraRgb(SWORD_ORDER[tier]), AS = auraScale(sc), R = (62 + tier * 12) * AS;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  for (const [id, tr] of sc.auraTrail || []) {
    if (tr.length < 2 || !input.hands.some(h => h.id === id)) continue;
    // 휘두른 길을 따라 남는 빛 띠 (오래될수록 가늘고 흐려짐)
    for (let i = 1; i < tr.length; i++) {
      const a = tr[i - 1], b = tr[i], k = Math.max(0, 1 - (t - b.t) / AURA_LIFE); if (Math.hypot(b.x - a.x, b.y - a.y) > 600) continue;
      g.strokeStyle = `rgba(${c},${k * 0.55})`; g.lineWidth = (26 + tier * 6) * k * AS; g.shadowColor = tier === 0 ? 'rgba(235,240,255,.9)' : sw.glow; g.shadowBlur = 24; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.shadowBlur = 0; g.strokeStyle = `rgba(255,255,255,${k * 0.85})`; g.lineWidth = (7 + tier) * k * (1 + (AS - 1) * 0.6); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    // 지나간 자리에 흐려지는 오라 그림자(잔상) 몇 개
    for (const age of [0.1, 0.2, 0.3, 0.4]) { const p = posAt(tr, t - age), k = 1 - age / 0.5, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, R * 0.8);
      gr.addColorStop(0, `rgba(${c},${0.35 * k})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, R * 0.8, 0, 7); g.fill(); }
  }
  for (const h of input.hands) {
    const p = gripOf(h), pulse = 1 + 0.09 * Math.sin(t * 8 + p.x * 0.01), r = R * pulse;
    const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.2, `rgba(${c},.8)`); gr.addColorStop(0.55, `rgba(${c},.32)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
    g.save(); g.translate(p.x, p.y); auraDeco(g, sw.kind, tier, r, t, h.id === 'bL' ? 1.7 : 0); g.restore();
  }
  g.restore();
}
// 단계마다 다른 모양 (손 위치가 원점). 용사=별빛, 영혼=혼불, 불꽃=불길, 혼돈=소용돌이, 악마=가시, 천사=후광과 깃털
function auraDeco(g, kind, tier, r, t, seed) {
  const n = 4 + tier;
  if (kind === 'hero') { /* 기본 오라: 장식 없이 흰 빛 + 빛 띠만 */ }
  else if (kind === 'soul') { for (let i = 0; i < n; i++) { const ph = (t * 0.9 + i / n + seed) % 1, x = Math.sin(ph * 9 + i) * r * 0.35, y = -ph * r * 1.5, a = (1 - ph) * 0.8, s = r * 0.16 * (1 - ph * 0.5);
    g.fillStyle = `rgba(150,225,255,${a})`; g.beginPath(); g.ellipse(x, y, s, s * 1.5, 0, 0, 7); g.fill(); } }
  else if (kind === 'fire') { for (let i = 0; i < n + 2; i++) { const ph = (t * 1.7 + i / (n + 2) + seed) % 1, x = Math.sin(i * 2.3 + t * 5) * r * 0.32, y = -ph * r * 1.5, s = r * 0.3 * (1 - ph);
    g.fillStyle = `rgba(255,${Math.round(190 - ph * 140)},40,${0.85 * (1 - ph)})`; g.beginPath(); g.moveTo(x, y - s * 1.8); g.quadraticCurveTo(x + s, y, x, y + s * 0.6); g.quadraticCurveTo(x - s, y, x, y - s * 1.8); g.fill(); } }
  else if (kind === 'chaos') { for (let arm = 0; arm < 2; arm++) for (let i = 0; i < 12; i++) { const rad = r * 0.15 + i * r * 0.065, a = t * 3.2 + i * 0.45 + arm * Math.PI + seed;
    g.fillStyle = `rgba(215,140,255,${0.9 - i * 0.06})`; g.beginPath(); g.arc(Math.cos(a) * rad, Math.sin(a) * rad, 7 - i * 0.35, 0, 7); g.fill(); } }
  else if (kind === 'demon') { const m = 8 + tier; for (let i = 0; i < m; i++) { const a = -t * 1.6 + i * 6.283 / m + seed, base = r * 0.5, tip = r * (0.95 + 0.12 * Math.sin(t * 7 + i * 2)), w = 0.14;
    g.fillStyle = 'rgba(255,70,110,.85)'; g.beginPath(); g.moveTo(Math.cos(a - w) * base, Math.sin(a - w) * base); g.lineTo(Math.cos(a) * tip, Math.sin(a) * tip); g.lineTo(Math.cos(a + w) * base, Math.sin(a + w) * base); g.closePath(); g.fill(); } }
  else if (kind === 'angel') { g.strokeStyle = 'rgba(255,245,170,.95)'; g.lineWidth = 6; g.beginPath(); g.ellipse(0, -r * 0.78, r * 0.42, r * 0.13, 0, 0, 7); g.stroke();
    for (let i = 0; i < 6; i++) { const a = t * 1.3 + i * 1.047 + seed, x = Math.cos(a) * r * 0.78, y = Math.sin(a) * r * 0.5; g.save(); g.translate(x, y); g.rotate(a + 1.57); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(0, 0, r * 0.07, r * 0.2, 0, 0, 7); g.fill(); g.restore(); } }
}
function drawKnives(g, sc) {
  if (sc.aura) return drawAuras(g, sc); // 과일 닌자: 칼 대신 오라
  const sw = SWORDS[swordTier(sc)], im = img(sw.img); if (!im) return;
  for (const h of input.hands) {
    const k = sc.knife.get(h.id), gp = gripOf(h), SC = swScale(sw); g.save(); g.translate(gp.x, gp.y); g.rotate(k ? k.base + k.ang : 0);
    g.shadowColor = sw.glow; g.shadowBlur = 26;
    g.drawImage(im, -sw.grip[0] * SC, -sw.grip[1] * SC, im.naturalWidth * SC, im.naturalHeight * SC);
    drawGlove(g, sw); g.restore();
  }
}
// 검 단계 표시: 6자루 중 지금 검, 다음 검까지 남은 처치 수(게이지)를 항상 보여 줌
function drawAuraHud(g, sc, x0, y0, w) { // 오라 6단계 표시: 지금 단계, 다음 단계까지 남은 개수
  const steps = sc.steps || NINJA_STEPS, kills = sc.kills || 0, cur = swordIndex(sc), next = steps[cur + 1], base = steps[cur], unit = sc.killUnit || '개', t = tnow();
  g.save(); rr(g, x0, y0, w, 135, 26); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
  SWORD_ORDER.forEach((key, i) => {
    const cx = x0 + w / 12 + i * w / 6, cy = y0 + 42, on = i <= cur, c = auraRgb(key), R = i === cur ? 30 + 3 * Math.sin(t * 6) : 24;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 1.4); gr.addColorStop(0, on ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.25)'); gr.addColorStop(0.45, `rgba(${c},${on ? 0.9 : 0.25})`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * 1.4, 0, 7); g.fill();
  });
  const bx = x0 + 28, bw = w - 56, ratio = next === undefined ? 1 : (kills - base) / (next - base);
  rr(g, bx, y0 + 92, bw, 12, 6); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); rr(g, bx, y0 + 92, Math.max(12, bw * ratio), 12, 6); g.fillStyle = SWORDS[SWORD_ORDER[cur]].bar; g.fill();
  text(g, AURA_NAMES[cur] + (next === undefined ? ' · 최종 오라!' : ' → 다음 ' + AURA_NAMES[cur + 1] + ' (' + (next - kills) + unit + ' 남음)'), x0 + w / 2, y0 + 120, 24, '#fff', 'center');
  g.restore();
}
function drawSwordHud(g, sc, x0 = W / 2 - 380, y0 = H - 150, w = 760) {
  if (sc.aura) return drawAuraHud(g, sc, x0, y0, w);
  const steps = sc.steps || NINJA_STEPS, kills = sc.kills || 0, cur = swordIndex(sc), next = steps[cur + 1], base = steps[cur], unit = sc.killUnit || '마리';
  g.save(); rr(g, x0, y0, w, 135, 26); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
  SWORD_ORDER.forEach((key, i) => {
    const cx = x0 + w / 12 + i * w / 6, on = i <= cur;
    if (i === cur) { g.beginPath(); g.arc(cx, y0 + 42, 40, 0, 7); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); }
    g.globalAlpha = on ? 1 : 0.3; sprite(g, SWORDS[key].img, cx, y0 + 42, 66); g.globalAlpha = 1;
  });
  const bx = x0 + 28, bw = w - 56, ratio = next === undefined ? 1 : (kills - base) / (next - base);
  rr(g, bx, y0 + 92, bw, 12, 6); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill();
  rr(g, bx, y0 + 92, Math.max(12, bw * ratio), 12, 6); g.fillStyle = SWORDS[SWORD_ORDER[cur]].bar; g.fill();
  const label = SWORDS[SWORD_ORDER[cur]].name + (next === undefined ? ' · 최종 검!' : ' → 다음 ' + SWORDS[SWORD_ORDER[cur + 1]].name + ' (' + (next - kills) + unit + ' 남음)');
  text(g, label, x0 + w / 2, y0 + 120, 24, '#fff', 'center');
  g.restore();
}
function swordWatch(sc) { // 검이 바뀌는 순간 크게 알림
  const i = swordIndex(sc), last = sc.lastIdx ?? 0;
  if (i > last) { const sw = SWORDS[SWORD_ORDER[i]]; floatText(W / 2, 420, sc.aura ? AURA_NAMES[i] + ' 각성!' : sw.name + ' 발동!', '#fff'); burst(W / 2, 470, sw.spark, 50, 800); sfx.win(); }
  sc.lastIdx = i;
}
// 시작 화면·카운트다운에서도 칼과 장갑이 손을 따라다니게 (게임 전에 먼저 익혀 보도록)
const previewStep = (sc, dt) => { if (!sc.knife) sc.knife = new Map(); for (const m of motion()) knifeUpdate(sc, m, dt); };
const previewDraw = (g, sc) => {
  if (sc.aura) drawAuras(g, sc); else { drawTrails(g, SWORDS[swordTier(sc)].trail); drawKnives(g, sc); }
  if (sc.phase !== 'ready') drawSwordHud(g, sc); // 시작 화면에서는 검 단계 표시를 보여주지 않음
  if (sc.phase === 'ready' && input.hands.length) text(g, sc.aura ? '손을 크게 휘둘러 보세요! 지나간 자리에 빛이 남아요' : '손을 움직여 칼을 휘둘러 보세요!', W / 2, 996, 32, '#fff', 'center'); // 맨 아래 전신 상태 문구(1030)와 안 겹치게
};

// 과일 닌자: 몬스터전처럼 20스테이지. 스테이지마다 벨 과일 목표가 늘고, 과일이 더 빠르고 많이 날아오고, 새 과일이 하나씩 추가됨. 5판마다 '과일 폭풍'
// 몬스터는 베면 벌칙이라 과일보다 엄격: 칼끝이 몬스터 한가운데(위험 구역)를 초당 1000px 이상으로 지나가며 90px 이상 움직여야 함 (칼날 몸통이 스치는 건 무시)
const MON_CORE = 0.55, MON_SPEED = 1000, MON_TRAVEL = 90;
const NINJA_TOTAL = 20, NINJA_MAXH = 5, MISS_LIMIT = 15; // 과일을 이만큼 놓치면 하트 1개
const NINJA_BLOCKS = [['푸른 하늘', 'bg_sky'], ['과일 마을', 'bg_village'], ['과일 운동장', 'bg_playground'], ['과일 우주', 'bg_space']];
function ninjaStage(n) {
  const no = n + 1, storm = no % 5 === 0, blk = Math.floor(n / 5);
  return {
    no, storm, title: storm ? '과일 폭풍!' : '스테이지 ' + no, sub: NINJA_BLOCKS[blk][0], bg: NINJA_BLOCKS[blk][1],
    target: Math.round((20 + n * 4) * (storm ? 1.3 : 1)),               // 이 스테이지에서 벨 과일 수 (20 → 약 96)
    every: Math.max(0.55, (0.9 - no * 0.025) * (storm ? 0.8 : 1)),       // 한 무리가 날아오르는 간격(초)
    wave: Math.min(7, 2 + Math.floor(no / 3) + (storm ? 2 : 0)),         // 한 무리의 과일 수 (처음부터 2개, 갈수록 7개까지)
    monsterP: storm ? 0 : Math.min(0.3, 0.06 + no * 0.012),              // 한 무리에 몬스터가 섞일 확률 (폭풍은 없음)
    kinds: FRUIT_ORDER.slice(0, Math.min(FRUIT_ORDER.length, 3 + Math.floor(n / 2))), // 2스테이지마다 새 과일 추가
  };
}
export function createNinjaScene(app) {
  const beginStage = (sc) => {
    const S = sc.S = ninjaStage(sc.stage), prev = sc.stage > 0 ? ninjaStage(sc.stage - 1).kinds.length : 0;
    sc.b = { mode: 'intro', t: 2.2 }; sc.sliced = 0; sc.spawnT = 0.5; sc.fruits = [];
    sc.newFruit = sc.stage > 0 && S.kinds.length > prev ? S.kinds[S.kinds.length - 1] : null; // 새 과일이 추가됐으면 알려 줌
  };
  const hurt = (sc, msg) => { // 하트가 줄어드는 순간: 균열 화면 + 쨍그랑
    sc.hearts--; sc.combo = 0; sc.flash = 0.45; sfx.bad(); hitScreen(); floatText(W / 2, 330, msg, '#ff8a8a');
    if (sc.hearts <= 0) { sc.doneTitle = '아쉬워요! ' + sc.S.no + '스테이지까지 갔어요'; sc.finish(); }
  };
  function slice(sc, f, m) {
    f.dead = true;
    if (f.kind === 'monster') {
      fx('mon_' + f.mon + '_hit', f.x, f.y, 230, 0, 0.5); fx('obj_smoke', f.x, f.y, 240, 0, 0.8);
      sc.pieces.push({ name: 'mon_' + f.mon + '_dead', x: f.x, y: f.y, vx: f.vx * 0.4, vy: -150, rot: 0, vr: rand(-1, 1), h: 130, life: 1.3 });
      burst(f.x, f.y, '#9b6bd6', 20, 550); hurt(sc, '몬스터를 베었다! ❤️-1'); return;
    }
    const info = FRUIT[f.kind], pts = 10 * Math.min(5, 1 + Math.floor(sc.combo / 3));
    sc.combo++; sc.best = Math.max(sc.best, sc.combo); sc.count++; sc.score += pts; sc.kills = (sc.kills || 0) + 1; sc.sliced++;
    const ang = Math.atan2(m.vy, m.vx), nx = -Math.sin(ang), ny = Math.cos(ang); // 칼과 수직 방향으로 갈라짐
    [-1, 1].forEach((s, i) => sc.pieces.push({ name: info.pieces[i], x: f.x, y: f.y, vx: f.vx * 0.5 + nx * s * 260, vy: f.vy * 0.5 + ny * s * 260 - 120, rot: f.rot, vr: s * rand(3, 7), h: info.ph, life: 1.4, flip: s < 0 && info.pieces[0] === info.pieces[1] }));
    burst(f.x, f.y, info.juice, 26, 650); floatText(f.x, f.y - 60, '+' + pts, '#fff'); sfx.swordHit(SWORDS[swordTier(sc)].kind);
    sc.slashes.push({ x1: m.px - m.vx * 0.06, y1: m.py - m.vy * 0.06, x2: m.x + m.vx * 0.05, y2: m.y + m.vy * 0.05, life: 0.25 });
  }
  const sc = gameShell(app, {
    backTo: 'move', hero: 'chr_ninja', heroH: 400, title: '과일 닌자', titleIcon: 'chr_ninja', desc: '날아오르는 과일을 손으로 휙! 베어 보세요', unit: '벤 과일', noTimer: true,
    previewStep: (sc, dt) => { sc.steps = NINJA_STEPS; sc.killUnit = '개'; previewStep(sc, dt); }, previewDraw,
    rules: [['공격', '팔 휘두르기'], ['목표', '과일을 베어 스테이지 클리어'], ['주의', '몬스터는 베지 않기']],
    descLines: ['손을 크게 휘둘러요 — 손이 지나간 자리에 빛이 남고 닿은 과일이 베어져요', '과일을 벨수록 손을 따라다니는 오라가 강해져요 ✨', '몬스터는 베면 하트가 줄어요 👾 · 한 번에 여러 개를 베면 보너스!'],
    duration: 7200, range: { lo: 0.16, hi: 0.84 }, star1: 0, star2: 0, star3: 0,
    stars: (sc) => (sc.cleared || 0) >= 20 ? 3 : (sc.cleared || 0) >= 10 ? 2 : (sc.cleared || 0) >= 5 ? 1 : 0,
    init(sc) {
      resetMotion();
      Object.assign(sc, { lastIdx: 0, kills: 0, steps: NINJA_STEPS, killUnit: '개', fruits: [], pieces: [], slashes: [], flash: 0, knife: new Map(), stage: 0, cleared: 0, hearts: NINJA_MAXH, missed: 0, sliced: 0 });
      beginStage(sc);
    },
    step(sc, dt) {
      sc.flash = Math.max(0, sc.flash - dt);
      const S = sc.S, fight = sc.b.mode === 'fight';
      if (!fight) { // 스테이지 시작·클리어 안내 중에는 과일이 새로 나오지 않음
        sc.b.t -= dt;
        if (sc.b.t <= 0) {
          if (sc.b.mode === 'intro') sc.b.mode = 'fight';
          else { sc.stage++; if (sc.stage >= NINJA_TOTAL) { sc.score += sc.hearts * 100; sc.doneTitle = '대승리! 과일 20스테이지를 모두 깼어요'; sc.finish(); } else beginStage(sc); }
        }
      } else {
        sc.spawnT -= dt;
        if (sc.spawnT <= 0 && sc.fruits.length < 18) {
          sc.spawnT = S.every * rand(0.85, 1.15);
          const n = S.wave + (Math.random() < 0.4 ? 1 : 0);
          let monsterUsed = false;
          for (let i = 0; i < n; i++) {
            const monster = !monsterUsed && Math.random() < S.monsterP; if (monster) monsterUsed = true;
            const kind = monster ? 'monster' : S.kinds[randInt(0, S.kinds.length - 1)], x = rand(320, W - 320), apex = rand(260, 640), vy = -Math.sqrt(2 * G * (H + 90 - apex));
            sc.fruits.push({ kind, mon: MON[randInt(0, MON.length - 1)], x, y: H + 90, vx: (W / 2 - x) * rand(0.15, 0.45) + rand(-80, 80), vy, rot: rand(0, 6), vr: rand(-4, 4), r: monster ? 95 : FRUIT[kind].r, dead: false });
          }
        }
      }
      for (const f of sc.fruits) { f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
      for (const f of sc.fruits) if (!f.dead && f.y > H + 140 && f.vy > 0 && f.kind !== 'monster') { // 놓친 과일
        f.dead = true; sc.combo = 0; sc.miss++;
        if (fight) { sc.missed++; if (sc.missed >= MISS_LIMIT) { sc.missed = 0; hurt(sc, '과일을 너무 많이 놓쳤어요! ❤️-1'); } }
      }
      sc.fruits = sc.fruits.filter(f => !(f.y > H + 160 && f.vy > 0) && !(f.dead));
      // 베기: 칼날이나 칼끝이 지나간 길이 과일과 만나고, 충분히 빠를 때
      for (const m of motion()) {
        const k = knifeUpdate(sc, m, dt);
        let n = 0;
        if (fight) for (const f of sc.fruits) {
          if (f.dead) continue;
          let hit;
          if (f.kind === 'monster') { // 칼끝이 한가운데를 확실히 휘둘러 지나갈 때만
            const dd = Math.hypot(k.tx - f.x, k.ty - f.y); f.near = Math.max(f.near || 0, dd < f.r * 1.5 ? 1 : 0); // 가까워지면 위험 구역이 진해짐
            const inside = m.speed > MON_SPEED && Math.hypot(k.tx - k.ptx, k.ty - k.pty) < 700 && segDist(k.ptx, k.pty, k.tx, k.ty, f.x, f.y) < f.r * MON_CORE;
            f.tr = f.tr || {}; f.tr[m.h.id] = inside ? (f.tr[m.h.id] || 0) + Math.hypot(k.tx - k.ptx, k.ty - k.pty) : 0;
            hit = f.tr[m.h.id] >= MON_TRAVEL;
          } else hit = bladeHits(k, f.x, f.y, f.r + 15 + auraHitR(sc)); // 과일은 후하게 (자르는 맛). 오라 단계가 오를수록 범위가 넓어짐
          if (hit) { slice(sc, f, { vx: m.vx, vy: m.vy, px: k.ptx, py: k.pty, x: k.tx, y: k.ty }); if (f.kind !== 'monster') n++; }
        }
        if (n >= 2) { const bn = 20 * (n - 1); sc.score += bn; floatText(k.tx, k.ty - 130, (n === 2 ? '더블! +' : n === 3 ? '트리플! +' : n + '연속! +') + bn, '#ffe066'); }
      }
      swordWatch(sc);
      if (fight && sc.hearts > 0 && sc.sliced >= S.target) { // 스테이지 클리어
        sc.cleared = S.no; sc.b = { mode: 'clear', t: 1.8 }; sc.score += 100 + S.no * 10; sc.hearts = Math.min(NINJA_MAXH, sc.hearts + 1); sfx.win(); burst(W / 2, 500, '#ffd84a', 50, 800);
      }
      sc.fruits = sc.fruits.filter(f => !f.dead);
      for (const p of sc.pieces) { p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; }
      sc.pieces = sc.pieces.filter(p => p.life > 0);
      for (const s of sc.slashes) s.life -= dt; sc.slashes = sc.slashes.filter(s => s.life > 0);
    },
    draw(g, sc, t) {
      if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.6 + ')'; g.fillRect(0, 0, W, H); }
      const S = sc.S;
      for (const f of sc.fruits) {
        g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
        if (f.kind === 'monster') {
          sprite(g, 'mon_' + f.mon + '_idle', f.x, f.y, 190, { rot: Math.sin(t * 6 + f.x) * 0.15 });
          g.shadowColor = 'transparent'; g.beginPath(); g.arc(f.x, f.y, f.r * MON_CORE, 0, 7);
          g.fillStyle = 'rgba(255,50,50,' + (f.near ? 0.32 : 0.14) + ')'; g.fill(); // 위험 구역: 안쪽을 붉게
          g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = (f.near ? 12 : 8); g.stroke(); // 밝은 배경에서도 보이게 흰 테두리 위에
          g.strokeStyle = 'rgba(255,40,40,1)'; g.lineWidth = f.near ? 8 : 5; g.setLineDash([14, 12]); g.lineDashOffset = -t * 30; g.stroke(); g.setLineDash([]); f.near = 0;
        } else sprite(g, FRUIT[f.kind].img, f.x, f.y, FRUIT[f.kind].h, { rot: f.rot });
        g.restore();
      }
      for (const p of sc.pieces) {
        g.save(); g.globalAlpha = Math.min(1, p.life / 0.4); g.translate(p.x, p.y); g.rotate(p.rot); if (p.flip) g.scale(-1, 1);
        sprite(g, p.name, 0, 0, p.h); g.restore();
      }
      for (const s of sc.slashes) { g.save(); g.globalAlpha = s.life / 0.25; g.strokeStyle = '#fff'; g.lineWidth = 12; g.lineCap = 'round'; g.shadowColor = '#7fd4ff'; g.shadowBlur = 24; g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke(); g.restore(); }
      drawKnives(g, sc); // 칼 대신 손을 따라다니는 오라와 잔상
      drawSwordHud(g, sc);
      // HUD: 하트, 스테이지, 남은 과일, 놓친 과일
      for (let i = 0; i < NINJA_MAXH; i++) text(g, '❤', 330 + i * 56, 70, 52, i < sc.hearts ? '#ff4d6d' : 'rgba(255,255,255,.25)', 'center');
      text(g, '놓침 ' + sc.missed + ' / ' + MISS_LIMIT, 330 + 2 * 56, 125, 28, 'rgba(255,255,255,.85)', 'center', 700);
      text(g, '스테이지 ' + S.no + '/' + NINJA_TOTAL + ' · ' + S.sub, W / 2, 110, 44, '#fff', 'center');
      text(g, '남은 과일 ' + Math.max(0, S.target - sc.sliced), W / 2, 165, 36, '#ffe066', 'center');
      if (sc.b.mode === 'intro') {
        shadowText(g, S.title, W / 2, 380, 120, S.storm ? '#ff8a8a' : '#ffe066'); shadowText(g, S.sub, W / 2, 500, 70, '#fff');
        text(g, '목표: 과일 ' + S.target + '개 베기', W / 2, 590, 50, '#cfe3ff', 'center');
        if (S.storm) text(g, '몬스터 없이 과일이 쏟아져요!', W / 2, 660, 44, '#ffd8a8', 'center');
        if (sc.newFruit) { text(g, '새 과일 등장!', W / 2 - 110, 740, 54, '#fff', 'center'); sprite(g, FRUIT[sc.newFruit].img, W / 2 + 150, 740, 130, { rot: Math.sin(t * 4) * 0.12 }); }
      }
      if (sc.b.mode === 'clear') shadowText(g, '스테이지 클리어! 🎉', W / 2, 480, 110, '#8ce99a');
    },
  });
  sc.aura = true; // 칼 대신 손 + 잔상 + 오라 (과일 닌자만)
  // 5스테이지마다 배경이 바뀜: 하늘 → 마을 → 운동장 → 우주
  Object.defineProperty(sc, 'bgName', { configurable: true, get: () => ((sc.phase === 'play' || sc.phase === 'count') && sc.S ? sc.S.bg : undefined) });
  return sc;
}

// ───────────────────────── 과일닌자 타임어택 (60초 안에 몇 개를 벨까? 스코어보드) ─────────────────────────
const TA_TIME = 60, TA_STEPS = [0, 12, 32, 60, 95, 140], TA_BGS = ['bg_sky', 'bg_village', 'bg_playground', 'bg_space'];
const AVATARS = ['mascot_happy', 'mascot_cheer', 'mascot_base', 'mon_slime_idle', 'mon_goblin_idle', 'mon_ghost_idle', 'mon_lich_idle', 'boss_idle'];
export function createFruitTimeScene(app) {
  function slice(sc, f, m) {
    f.dead = true;
    if (f.kind === 'monster') { // 몬스터를 베면 시간이 5초 줄어듦
      fx('mon_' + f.mon + '_hit', f.x, f.y, 230, 0, 0.5); fx('obj_smoke', f.x, f.y, 240, 0, 0.8);
      sc.pieces.push({ name: 'mon_' + f.mon + '_dead', x: f.x, y: f.y, vx: f.vx * 0.4, vy: -150, rot: 0, vr: rand(-1, 1), h: 130, life: 1.3 });
      burst(f.x, f.y, '#9b6bd6', 20, 550); sc.time -= 5; sc.combo = 0; sc.flash = 0.45; sfx.bad(); hitScreen(); floatText(f.x, f.y - 80, '-5초', '#ff8a8a'); return;
    }
    const info = FRUIT[f.kind], pts = 10 * Math.min(5, 1 + Math.floor(sc.combo / 3));
    sc.combo++; sc.best = Math.max(sc.best, sc.combo); sc.count++; sc.score += pts; sc.kills = (sc.kills || 0) + 1;
    const ang = Math.atan2(m.vy, m.vx), nx = -Math.sin(ang), ny = Math.cos(ang);
    [-1, 1].forEach((s, i) => sc.pieces.push({ name: info.pieces[i], x: f.x, y: f.y, vx: f.vx * 0.5 + nx * s * 260, vy: f.vy * 0.5 + ny * s * 260 - 120, rot: f.rot, vr: s * rand(3, 7), h: info.ph, life: 1.4, flip: s < 0 && info.pieces[0] === info.pieces[1] }));
    burst(f.x, f.y, info.juice, 26, 650); floatText(f.x, f.y - 60, '+' + pts, '#fff'); sfx.swordHit(SWORDS[swordTier(sc)].kind);
    sc.slashes.push({ x1: m.px - m.vx * 0.06, y1: m.py - m.vy * 0.06, x2: m.x + m.vx * 0.05, y2: m.y + m.vy * 0.05, life: 0.25 });
  }
  async function pickAvatar(sc, av) { // 캐릭터를 고르면 기록이 저장되고 스코어보드가 나옴
    if (sc.saved) return; sc.saved = true;
    const res = await saveRecord('fruit', { avatar: av, count: sc.count, score: sc.score, combo: sc.best });
    sc.myNum = res.num; sc.rank = res.rank; sc.board = res.board.slice(0, 10); sc.stage2 = 'board'; sc.buttons = sc.doneButtons; sfx.win();
  }
  const sc = gameShell(app, {
    backTo: 'move', hero: 'chr_fruittime', heroH: 380, title: '과일닌자 타임어택', titleIcon: 'chr_fruittime', unit: '벤 과일',
    previewStep: (sc, dt) => { sc.steps = TA_STEPS; sc.killUnit = '개'; previewStep(sc, dt); }, previewDraw,
    rules: [['목표', TA_TIME + '초 안에 과일 많이 베기'], ['순위', '스코어보드에 기록돼요'], ['주의', '몬스터를 베면 -5초']],
    descLines: [], duration: TA_TIME, range: { lo: 0.16, hi: 0.84 }, star1: 0, star2: 0, star3: 0,
    stars: (sc) => sc.count >= 50 ? 3 : sc.count >= 30 ? 2 : sc.count >= 15 ? 1 : 0,
    onEnter(sc) { loadScores().then(d => { sc.top = (d.fruit || []).slice(0, 3); }); },
    readyDraw(g, sc) { // 지금 1~3등 미리 보기
      const x0 = 1500, y0 = 330; rr(g, x0, y0, 400, 330, 30); g.fillStyle = 'rgba(8,12,40,.55)'; g.fill();
      text(g, '오늘의 순위', x0 + 200, y0 + 40, 36, '#ffe066', 'center');
      const top = sc.top || [];
      if (!top.length) text(g, '아직 기록이 없어요', x0 + 200, y0 + 170, 30, 'rgba(255,255,255,.8)', 'center', 700);
      top.forEach((r, i) => { const y = y0 + 110 + i * 82; text(g, (i + 1) + '위', x0 + 50, y, 34, i === 0 ? '#ffd43b' : '#fff', 'center'); sprite(g, r.avatar, x0 + 125, y, 58); text(g, '손님 ' + r.num, x0 + 175, y - 12, 26, '#fff', 'left', 700); text(g, r.count + '개', x0 + 175, y + 20, 28, '#8ce99a', 'left'); });
    },
    init(sc) { resetMotion(); Object.assign(sc, { lastIdx: 0, kills: 0, steps: TA_STEPS, killUnit: '개', fruits: [], pieces: [], slashes: [], flash: 0, knife: new Map(), elapsed: 0, spawnT: 0.3, stage2: null, saved: false, myNum: null }); },
    step(sc, dt) {
      sc.elapsed += dt; sc.flash = Math.max(0, sc.flash - dt);
      const e = sc.elapsed, wave = Math.min(6, 2 + Math.floor(e / 12)), every = Math.max(0.5, 0.85 - e * 0.005), mp = Math.min(0.22, 0.05 + e * 0.003);
      const kinds = FRUIT_ORDER.slice(0, Math.min(FRUIT_ORDER.length, 4 + Math.floor(e / 8))); // 시간이 갈수록 새 과일이 섞임
      sc.spawnT -= dt;
      if (sc.spawnT <= 0 && sc.fruits.length < 18) {
        sc.spawnT = every * rand(0.85, 1.15);
        const n = wave + (Math.random() < 0.4 ? 1 : 0); let monsterUsed = false;
        for (let i = 0; i < n; i++) {
          const monster = !monsterUsed && Math.random() < mp; if (monster) monsterUsed = true;
          const kind = monster ? 'monster' : kinds[randInt(0, kinds.length - 1)], x = rand(320, W - 320), apex = rand(260, 640), vy = -Math.sqrt(2 * G * (H + 90 - apex));
          sc.fruits.push({ kind, mon: MON[randInt(0, MON.length - 1)], x, y: H + 90, vx: (W / 2 - x) * rand(0.15, 0.45) + rand(-80, 80), vy, rot: rand(0, 6), vr: rand(-4, 4), r: monster ? 95 : FRUIT[kind].r, dead: false });
        }
      }
      for (const f of sc.fruits) { f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; }
      for (const f of sc.fruits) if (!f.dead && f.y > H + 140 && f.vy > 0 && f.kind !== 'monster') { f.dead = true; sc.combo = 0; sc.miss++; }
      sc.fruits = sc.fruits.filter(f => !(f.y > H + 160 && f.vy > 0) && !(f.dead));
      for (const m of motion()) {
        const k = knifeUpdate(sc, m, dt); let n = 0;
        for (const f of sc.fruits) {
          if (f.dead) continue; let hit;
          if (f.kind === 'monster') { // 몬스터는 과일 닌자와 같은 엄격한 판정
            f.near = Math.max(f.near || 0, Math.hypot(k.tx - f.x, k.ty - f.y) < f.r * 1.5 ? 1 : 0);
            const inside = m.speed > MON_SPEED && Math.hypot(k.tx - k.ptx, k.ty - k.pty) < 700 && segDist(k.ptx, k.pty, k.tx, k.ty, f.x, f.y) < f.r * MON_CORE;
            f.tr = f.tr || {}; f.tr[m.h.id] = inside ? (f.tr[m.h.id] || 0) + Math.hypot(k.tx - k.ptx, k.ty - k.pty) : 0; hit = f.tr[m.h.id] >= MON_TRAVEL;
          } else hit = bladeHits(k, f.x, f.y, f.r + 15 + auraHitR(sc)); // 오라 단계가 오를수록 범위가 넓어짐
          if (hit) { slice(sc, f, { vx: m.vx, vy: m.vy, px: k.ptx, py: k.pty, x: k.tx, y: k.ty }); if (f.kind !== 'monster') n++; }
        }
        if (n >= 2) { const bn = 20 * (n - 1); sc.score += bn; floatText(k.tx, k.ty - 130, (n === 2 ? '더블! +' : n === 3 ? '트리플! +' : n + '연속! +') + bn, '#ffe066'); }
      }
      swordWatch(sc);
      sc.fruits = sc.fruits.filter(f => !f.dead);
      for (const p of sc.pieces) { p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; }
      sc.pieces = sc.pieces.filter(p => p.life > 0);
      for (const s of sc.slashes) s.life -= dt; sc.slashes = sc.slashes.filter(s => s.life > 0);
    },
    draw(g, sc, t) {
      if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.6 + ')'; g.fillRect(0, 0, W, H); }
      for (const f of sc.fruits) {
        g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
        if (f.kind === 'monster') {
          sprite(g, 'mon_' + f.mon + '_idle', f.x, f.y, 190, { rot: Math.sin(t * 6 + f.x) * 0.15 });
          g.shadowColor = 'transparent'; g.beginPath(); g.arc(f.x, f.y, f.r * MON_CORE, 0, 7);
          g.fillStyle = 'rgba(255,50,50,' + (f.near ? 0.32 : 0.14) + ')'; g.fill();
          g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = f.near ? 12 : 8; g.stroke();
          g.strokeStyle = 'rgba(255,40,40,1)'; g.lineWidth = f.near ? 8 : 5; g.setLineDash([14, 12]); g.lineDashOffset = -t * 30; g.stroke(); g.setLineDash([]); f.near = 0;
        } else sprite(g, FRUIT[f.kind].img, f.x, f.y, FRUIT[f.kind].h, { rot: f.rot });
        g.restore();
      }
      for (const p of sc.pieces) { g.save(); g.globalAlpha = Math.min(1, p.life / 0.4); g.translate(p.x, p.y); g.rotate(p.rot); if (p.flip) g.scale(-1, 1); sprite(g, p.name, 0, 0, p.h); g.restore(); }
      for (const s of sc.slashes) { g.save(); g.globalAlpha = s.life / 0.25; g.strokeStyle = '#fff'; g.lineWidth = 12; g.lineCap = 'round'; g.shadowColor = '#7fd4ff'; g.shadowBlur = 24; g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke(); g.restore(); }
      drawKnives(g, sc); drawSwordHud(g, sc);
      shadowText(g, '벤 과일 ' + sc.count, W / 2, 105, 70, '#fff');
      if (sc.time <= 10) text(g, '서둘러요!', W / 2, 175, 44, '#ff8a8a', 'center');
    },
    onDone(sc) { // 게임이 끝나면 먼저 캐릭터를 고름 (두 손 모으기)
      sc.doneButtons = sc.buttons; sc.stage2 = 'pick'; sc.saved = false;
      const cw = 300, ch = 240, gap = 40, x0 = (W - (4 * cw + 3 * gap)) / 2;
      sc.buttons = AVATARS.map((av, i) => new Button({
        x: x0 + (i % 4) * (cw + gap), y: 395 + Math.floor(i / 4) * (ch + 25), w: cw, h: ch, label: av, dwellTime: 1.0, /* 두 손을 모아야 고름 (전신 모드에서 양손이 따로 캐릭터를 골라 버리던 문제) */ onClick: () => pickAvatar(sc, av),
        draw(g, b) { rr(g, b.x, b.y, b.w, b.h, 40); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); sprite(g, av, b.x + b.w / 2, b.y + b.h / 2, b.h - 50); },
      }));
    },
    doneDraw(g, sc) {
      if (sc.stage2 === 'board') { // 스코어보드 Top 10
        shadowText(g, '스코어보드', W / 2, 100, 64, '#ffe066');
        shadowText(g, '내 기록  ' + sc.rank + '위 · ' + sc.count + '개 · ' + sc.score + '점', W / 2, 190, 60, sc.rank <= 3 ? '#ffd43b' : '#8ce99a');
        const x0 = W / 2 - 620; rr(g, x0, 415, 1240, 650, 40); g.fillStyle = 'rgba(8,12,40,.72)'; g.fill();
        const hd = (s, x, al) => text(g, s, x, 455, 28, 'rgba(255,255,255,.6)', al, 700);
        hd('순위', x0 + 80, 'center'); hd('캐릭터', x0 + 250, 'left'); hd('벤 과일', x0 + 860, 'right'); hd('점수', x0 + 1040, 'right'); hd('콤보', x0 + 1180, 'right');
        (sc.board || []).forEach((r, i) => {
          const y = 505 + i * 55, me = r.num === sc.myNum;
          if (me) { rr(g, x0 + 24, y - 25, 1192, 50, 16); g.fillStyle = 'rgba(255,212,59,.28)'; g.fill(); }
          text(g, String(i + 1), x0 + 80, y, 38, i === 0 ? '#ffd43b' : '#fff', 'center');
          sprite(g, r.avatar, x0 + 175, y, 52); text(g, '손님 ' + r.num + (me ? '  ← 나' : ''), x0 + 250, y, 36, me ? '#ffd43b' : '#fff', 'left', 700);
          text(g, r.count + '개', x0 + 860, y, 38, '#8ce99a', 'right'); text(g, String(r.score), x0 + 1040, y, 36, '#fff', 'right', 700); text(g, String(r.combo), x0 + 1180, y, 36, '#ffa94d', 'right', 700);
        });
        return true;
      }
      shadowText(g, '끝! ' + sc.count + '개 베었어요', W / 2, 150, 100, '#ffe066');
      text(g, '점수 ' + sc.score + ' · 최고 콤보 ' + sc.best, W / 2, 255, 46, '#cfe3ff', 'center');
      text(g, '내 캐릭터를 골라 기록을 남겨요 · ' + pickHint(), W / 2, 335, 42, '#fff', 'center');
      return true;
    },
  });
  sc.aura = true; // 칼 대신 손 + 잔상 + 오라 (과일 닌자와 같은 방식)
  Object.defineProperty(sc, 'bgName', { configurable: true, get: () => ((sc.phase === 'play' || sc.phase === 'count') && sc.elapsed !== undefined ? TA_BGS[Math.min(3, Math.floor(sc.elapsed / 15))] : undefined) });
  return sc;
}

// ───────────────────────── 2. 몬스터전 (20스테이지, 5판마다 보스) ─────────────────────────
// hp = 쓰러뜨리려면 몇 번 휘둘러야 하는지. 슬라임류는 1~2대, 나머지는 3~6대
const MON_DEF = {
  slime: { hp: 1, h: 150, speed: 0 },
  slime2: { hp: 2, h: 150, speed: 25 },
  goblin: { hp: 3, h: 190, speed: 70 },
  bat: { hp: 3, h: 150, speed: 200, fly: true },
  ghost: { hp: 3, h: 170, speed: 110, fly: true },
  spider: { hp: 4, h: 170, speed: 130 },
  skeleton: { hp: 4, h: 200, speed: 60 },
  lich: { hp: 5, h: 210, speed: 50 },
  mimic: { hp: 5, h: 200, speed: 90 },
  golem: { hp: 6, h: 240, speed: 35 },
};
// 상태(평소·맞음·쓰러짐)마다 그림 크기가 다르므로, 평소 그림 기준 비율을 맞춰서 그림
function monK(type, state) { const a = img('mon_' + type + '_idle'), b = img('mon_' + type + '_' + state); return a && b ? b.naturalHeight / a.naturalHeight : 1; }
const TOTAL_STAGES = 20, MAXH = 5;
const BLOCKS = [ // 5스테이지마다 배경 이야기와 나오는 몬스터가 달라짐
  { sub: '푸른 초원', types: ['slime', 'slime', 'slime', 'slime2', 'slime2', 'goblin', 'goblin'] },
  { sub: '어둠의 동굴', types: ['slime', 'slime2', 'goblin', 'bat', 'bat', 'ghost', 'ghost', 'skeleton'] },
  { sub: '거미 둥지', types: ['slime2', 'goblin', 'bat', 'ghost', 'spider', 'spider', 'skeleton', 'skeleton', 'lich'] },
  { sub: '마왕의 성', types: ['slime2', 'goblin', 'bat', 'ghost', 'spider', 'skeleton', 'lich', 'lich', 'mimic', 'mimic', 'golem'] },
];
const BOSS_DEFS = [
  { name: '아기 드래곤', hp: 150, hue: 190, atk: 2.6, warn: 1.25, scale: 0.95, minions: 0 },
  { name: '화난 드래곤', hp: 230, hue: 100, atk: 2.3, warn: 1.1, scale: 1.0, minions: 0 },
  { name: '불꽃 드래곤', hp: 320, hue: 300, atk: 2.0, warn: 1.0, scale: 1.1, minions: 14 },
  { name: '대왕 드래곤', hp: 450, hue: 0, atk: 1.7, warn: 0.9, scale: 1.2, minions: 10 },
];
// n: 0부터 시작하는 스테이지 번호. 갈수록 몬스터가 많아지고 빨리 공격함
function stageDef(n) {
  const no = n + 1, blk = Math.floor(n / 5), k = no - 1 - Math.floor((no - 1) / 5); // k: 보스를 뺀 일반 스테이지 순번 (0~15)
  if (no % 5 === 0) { const B = BOSS_DEFS[no / 5 - 1]; return { boss: true, no, title: '⚠ 보스 등장!', ...B, sub: B.name }; }
  return {
    no, title: `스테이지 ${no}`, sub: BLOCKS[blk].sub, types: BLOCKS[blk].types,
    count: 20 + Math.round(k * 5.33), every: Math.max(0.25, 0.9 - k * 0.045), crowd: Math.max(0.65, 1 - k * 0.023), // 스테이지 1은 20마리 → 19는 100마리
    alive: Math.min(26, 6 + Math.floor(k * 1.3)), life: Math.max(4.5, 7.5 - k * 0.2),
  };
}

// ───────── 몬스터전 필살기 '마법진 주문' ─────────
// 두 팔을 번쩍 들어 다빈치처럼 좌우로 활짝 펴서 大자 → 1단계(맨 아래 안개). 그 자세에서 박수 한 번 → 2단계(마법진).
// 다시 벌렸다 모으며 박수가 모두 세 번이 되면 3단계(수정 기둥) 완성 → 1초 뒤 섬광과 함께 폭발. 한 게임에 3번.
const SPELL_HOLD = 0.6, SPELL_IDLE = 4, SPELL_FIRE = 1.0, SPELL_STARS = 3;
const newSpell = () => ({ lv: 0, hold: 0, claps: 0, needApart: false, idle: 0, fire: 0, a: [0, 0, 0], burst: 0, flashT: 0 });
function spellInput() { // 두 손의 거리와 자세 (전신 모드는 어깨너비 기준, 손 인식 모드는 화면 픽셀 기준)
  const hs = input.hands; if (hs.length < 2) return null;
  const a = hs[0], b = hs[1], d = Math.hypot(a.x - b.x, a.y - b.y), lm = pose.lm;
  if (input.bodyMode && lm && lm[11] && lm[12]) {
    const sw = Math.max(40, Math.hypot((lm[11].x - lm[12].x) * W, (lm[11].y - lm[12].y) * H)), shY = (lm[11].y + lm[12].y) / 2 * H, hOk = (h) => h.y < shY + 0.8 * sw && h.y > shY - 2.0 * sw;
    return { spread: d > 2.4 * sw && hOk(a) && hOk(b), apart: d > 2.0 * sw, together: d < 1.0 * sw };
  }
  return { spread: d > 1000, apart: d > 650, together: d < 240 };
}
// 반환: 'explode' = 지금 폭발해야 함
const SWING_SPEED = 1100; // px/초. 이보다 빠르게, 두 손이 서로 가까워지는 방향이 아니게 움직이면 '휘두름'
function updateSpell(sc, dt, active, ms) {
  const sp = sc.sp; for (let i = 0; i < 3; i++) sp.a[i] += ((sp.lv > i ? 1 : 0) - sp.a[i]) * Math.min(1, dt * 7);
  sp.burst = Math.max(0, sp.burst - dt); sp.flashT = Math.max(0, sp.flashT - dt);
  if (!active) return null;
  if (sp.fire > 0) { sp.fire -= dt; return sp.fire <= 0 ? 'explode' : null; }
  if (sc.stars <= 0 && sp.lv === 0) return null;
  const I = spellInput();
  if (sp.lv === 0) {
    const guarding = sc.atk && sc.atk.type === 'guard'; // 방어 신호 중에는 시작하지 않음
    if (I && I.spread && !guarding) sp.hold += dt; else sp.hold = Math.max(0, sp.hold - dt * 2);
    if (sp.hold >= SPELL_HOLD) { sp.lv = 1; sp.claps = 0; sp.needApart = false; sp.idle = 0; sfx.good(); }
    return null;
  }
  sp.idle += dt; if (sp.idle > SPELL_IDLE) { sp.lv = 0; sp.hold = 0; sp.claps = 0; return null; } // 오래 쉬면 주문이 풀림 (별은 그대로)
  // 박수를 치지 않고 팔을 휘두르면 시전 종료: 손이 빠르게 움직이는데 두 손 사이 거리는 별로 안 변함(=박수가 아닌 휘두름)
  { const hs = input.hands, d = hs.length >= 2 ? Math.hypot(hs[0].x - hs[1].x, hs[0].y - hs[1].y) : null, rate = d !== null && sp.prevD !== undefined && dt > 0 ? Math.abs(d - sp.prevD) / dt : 0, fast = Math.max(0, ...(ms || []).map(m => m.speed));
    sp.prevD = d === null ? undefined : d; sp.swingT = (fast > SWING_SPEED && rate < fast * 0.45) ? (sp.swingT || 0) + dt : Math.max(0, (sp.swingT || 0) - dt * 0.7);
    if (sp.swingT > 0.1) { sp.lv = 0; sp.hold = 0; sp.claps = 0; sp.swingT = 0; sp.needApart = false; sfx.bad(); floatText(W / 2, 330, '팔을 휘둘러서 필살기가 취소됐어요', '#e8c8ff'); return null; } }
  if (!I) return null;
  if (sp.needApart) { if (I.apart) sp.needApart = false; }
  else if (I.together) {
    sp.claps++; sp.needApart = true; sp.idle = 0;
    if (sp.claps === 1) { sp.lv = 2; sfx.good(); }
    else if (sp.claps >= 3) { sp.lv = 3; sp.fire = SPELL_FIRE; sc.stars--; sfx.win(); }
    else sfx.pop();
  }
  return null;
}
function drawSpell(g, sp, t) { // 마법진 3겹을 같은 자리에 겹쳐 쌓음: ① 바닥의 안개 ② 그 위에 마법진(같은 중심) ③ 마법진 한가운데에서 솟아오르는 수정 기둥
  const cx = W / 2, gy = 700, base = 1.1; // gy = 바닥(마법진 중심) 높이
  for (let i = 0; i < 3; i++) {
    const a = sp.a[i]; if (a < 0.02) continue; const im = img('fx_circle_' + (i + 1)); if (!im) continue;
    const e = 1 - Math.pow(1 - Math.min(1, a), 3), bst = sp.burst > 0 ? 1 + (1 - sp.burst / 0.7) * 0.5 : 1, pulse = 1 + (sp.lv >= 3 ? 0.04 * Math.sin(t * 28) : 0.015 * Math.sin(t * 3 + i));
    const k = base * (0.7 + 0.3 * e) * bst * pulse, w = im.naturalWidth * k, h = im.naturalHeight * k;
    const x = cx - w / 2, y = i === 2 ? gy - 12 - h + (1 - e) * 90 : gy - h / 2 - (i === 1 ? 6 : 0); // 수정 기둥은 바닥에서 위로 서 있고, 올라올 때 아래에서 솟음
    g.save(); g.globalAlpha = Math.min(1, a) * (sp.burst > 0 ? sp.burst / 0.7 : 1); g.drawImage(im, x, y, w, h);
    if (sp.lv >= 3) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= 0.3 + 0.25 * Math.sin(t * 24); g.drawImage(im, x, y, w, h); } // 발동 직전에 빛이 깜빡임
    g.restore();
  }
}
function drawSpellHud(g, sc, t) { // 안내 문구, 충전 게이지, 남은 필살기(별)
  const sp = sc.sp;
  if (sp.lv === 0 && sp.hold > 0.05) { shadowText(g, '필살기 시전 중...', W / 2, 205, 46, '#e8c8ff'); rr(g, W / 2 - 200, 232, 400, 16, 8); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); rr(g, W / 2 - 200, 232, 400 * clamp(sp.hold / SPELL_HOLD, 0, 1), 16, 8); g.fillStyle = '#d9a7ff'; g.fill(); }
  const hint = sp.lv === 1 ? '그대로 박수 한 번! 👏' : sp.lv === 2 ? '다시 벌리고 박수 ' + (3 - sp.claps) + '번 더!' : sp.lv >= 3 ? '필살기 발동!!' : '';
  if (hint) shadowText(g, hint, W / 2, 285, 60, sp.lv >= 3 ? '#fff' : '#e8c8ff');
  for (let i = 0; i < SPELL_STARS; i++) star(g, W - 250 + i * 80, 200, 30, i < sc.stars ? '#d9a7ff' : 'rgba(255,255,255,.22)');
  text(g, '필살기', W - 170, 250, 24, 'rgba(255,255,255,.85)', 'center', 700);
  if (sc.stars === 1 && sc.hearts <= 1 && sp.lv === 0) shadowText(g, '필살기를 쓸 수 있어요!', W / 2, 235, 40, '#e8c8ff');
}
function drawSpellFlash(g, sp) { // 폭발: 하얀 섬광이 화면을 덮었다가 사라지고, 보랏빛 충격파가 퍼짐
  if (sp.flashT <= 0) return; const k = sp.flashT / 0.9; g.save();
  g.fillStyle = `rgba(255,255,255,${Math.pow(Math.min(1, k * 1.5), 1.3)})`; g.fillRect(0, 0, W, H);
  g.strokeStyle = `rgba(215,150,255,${k})`; g.lineWidth = 70 * k + 6; g.beginPath(); g.arc(W / 2, 590, (1 - k) * 1500, 0, 7); g.stroke(); g.restore();
}

export function createBattleScene(app, quiet = false) { // quiet: 층간소음 모드 — 빨간 구역은 몸 대신 팔을 빼서 피함
  const beginStage = (sc) => {
    const S = sc.S = stageDef(sc.stage);
    sc.b = { mode: 'intro', t: 2.0 }; sc.mons = []; sc.spawned = 0; sc.spawnT = 0.3; sc.minT = S.minions || 0;
    Music.play('battle'); // 보스 스테이지도 같은 곡을 끊지 않고 이어서 틂 (보스 전용 녹음 곡이 없어 합성 음악으로 바뀌며 끊기던 문제)
    if (S.boss) Object.assign(sc, { hp: S.hp, atk: null, atkT: S.atk, hurt: 0, defeatT: 0, bIntro: 1.2 });
  };
  const bossPos = (sc) => ({ x: W / 2 + Math.sin(sc.clock * (0.9 + sc.S.no * 0.02)) * 360, y: 520 + Math.sin(sc.clock * 1.7) * 18 });
  const hurtPlayer = (sc, msg) => {
    if ((sc.invuln || 0) > 0) return; // 필살기 직후 3초는 무적
    sc.hearts--; sc.combo = 0; sc.flash = 0.45; sfx.bad(); hitScreen(); // 균열 화면 + 쨍그랑 floatText(W / 2, 330, msg, '#ff8a8a');
    if (sc.hearts <= 0) { sc.doneTitle = `아쉬워요! ${sc.S.no}스테이지까지 갔어요`; sc.finish(); }
  };
  function spawnMon(sc, S, types) {
    const list = types || S.types, type = list[randInt(0, list.length - 1)], def = MON_DEF[type];
    let x = 0, y = 0;
    for (let k = 0; k < 20; k++) {
      x = rand(300, W - 300); y = rand(400, 760); // 던전 바닥 근처
      if (sc.mons.every(m => Math.hypot(m.x - x, m.y - y) > 200 * (S.crowd || 1)) && input.hands.every(h => Math.hypot(h.x - x, h.y - y) > 260)) break;
    }
    const hp = def.hp, dir = Math.random() < 0.5 ? -1 : 1, life = (S.life || 6) + (hp - 1) * 0.8; // 체력이 높을수록 공격까지 시간이 조금 더 걸림
    sc.mons.push({ type, def, h: def.h * (S.crowd || 1), x, y, by: y, hp, hpMax: hp, life, max: life, age: 0, hurt: 0, cd: 0, ph: rand(0, 6), vx: dir * def.speed * rand(0.6, 1), state: 'alive' });
    sc.spawned++;
  }
  function setClass(sc, id) { // 전사 = 칼, 마법사 = 손 + 잔상 + 오라(더 크게). 바꾸면 칼·잔상 기록을 비움
    sc.cls = id; sc.aura = id === 'mage'; sc.auraScale = id === 'mage' ? 1.4 : 1; sc.knife = new Map(); sc.auraTrail = new Map(); sfx.good();
  }
  function castSpell(sc) { // 필살기 폭발: 몬스터 전부 처치, 보스는 체력 30% 피해, 3초 무적
    const S = sc.S, sp = sc.sp; sp.flashT = 0.9; sp.burst = 0.7; sp.lv = 0; sp.claps = 0; sp.hold = 0; sp.fire = 0; sc.invuln = Math.max(sc.invuln || 0, 3);
    sfx.win(); burst(W / 2, 590, '#d9a7ff', 90, 1100); burst(W / 2, 590, '#ffffff', 50, 900);
    for (const m of sc.mons) if (m.state === 'alive') killMon(sc, m);
    sc.mons = sc.mons.filter(m => m.state === 'alive');
    if (S.boss && sc.hp > 0) { const dmg = Math.round(S.hp * 0.3); sc.hp = Math.max(1, sc.hp - dmg); sc.atk = null; sc.atkT = S.atk; sc.hurt = 0.4; floatText(W / 2, 360, '보스에게 큰 피해! -' + dmg, '#ffe066'); }
    floatText(W / 2, 440, '필살기 발동!', '#fff');
  }
  function killMon(sc, m) {
    m.state = 'gone';
    const mult = Math.min(4, 1 + Math.floor(sc.combo / 5)), pts = 30 * mult;
    sc.score += pts; sc.count++; sc.kills = (sc.kills || 0) + 1;
    fx('obj_smoke', m.x, m.y, m.h * 1.3, 0, 0.8); burst(m.x, m.y, '#ffd84a', 24, 600);
    sc.pieces.push({ name: 'mon_' + m.type + '_dead', x: m.x, y: m.y + 14, vx: 0, vy: 0, rot: 0, vr: 0, still: true, h: m.h * 1.0 * monK(m.type, 'dead'), life: 1.7 }); // 쓰러진 채 제자리에 남음
    floatText(m.x, m.y - 80, '+' + pts, '#ffe066'); sfx.slice();
  }
  // 몬스터 움직임·공격·칼에 맞는 처리 (일반 스테이지와 보스 스테이지의 졸개가 같이 씀)
  function updateMons(sc, dt, ms) {
    for (const m of sc.mons) {
      if (m.state !== 'alive') continue;
      m.age += dt; m.hurt = Math.max(0, m.hurt - dt); m.cd = Math.max(0, m.cd - dt); m.life -= dt;
      m.x += (m.vx + (m.kvx || 0)) * dt; if (m.kvx) { m.kvx *= Math.pow(0.004, dt); if (Math.abs(m.kvx) < 20) m.kvx = 0; } // 맞고 밀려난 속도는 마찰로 줄어듦
      if (m.x < 260 || m.x > W - 260) m.vx *= -1;
      if (m.def.fly) m.y = m.by + Math.sin(sc.clock * 3 + m.ph) * 80; // 박쥐는 날아다님
      if (m.life <= 0) { m.state = 'gone'; fx('mon_' + m.type + '_hit', m.x, m.y, m.h * 1.4 * monK(m.type, 'hit'), 0, 0.5); if (sc.invuln <= 0) { hurtPlayer(sc, '몬스터에게 맞았다! ❤️-1'); sc.invuln = 0.9; } }
    }
    // 칼에 맞는 처리: 한 번 휘두를 때 한 번만 맞음 (칼날이 몬스터에서 벗어나야 다시 맞힐 수 있음), 피해는 항상 1
    for (const m of sc.mons) {
      if (m.state !== 'alive' || m.age < 0.35) continue;
      let hit = null;
      for (const mo of ms) { const k = sc.knife.get(mo.h.id); if (k && bladeHits(k, m.x, m.y, m.h * 0.42 + 20 + (sc.aura ? auraHitR(sc) * 0.7 : 0))) { hit = { mo, k }; break; } }
      if (!hit) { m.lock = false; continue; }
      if (m.lock || m.cd > 0) continue;
      m.lock = true; m.cd = 0.3; m.hp -= 1; m.hurt = 0.22; { const dir = Math.sign(hit.mo.vx || 1); m.kvx = dir * clamp(hit.k.speed * 0.4, 300, 1000); hit.k.av = (hit.k.av || 0) - dir * 4; } // 휘두른 방향으로 밀림 + 칼이 받는 반동 sc.combo++; sc.best = Math.max(sc.best, sc.combo);
      { const sw = SWORDS[swordTier(sc)]; burst(hit.k.tx, hit.k.ty, sw.spark, sc.aura ? 26 : 12, sc.aura ? 760 : 480); if (sc.aura) burst(m.x, m.y, '#ffffff', 10, 520); sfx.swordHit(sw.kind); } // 마법사: 타격 이펙트가 더 큼
      if (m.hp <= 0) killMon(sc, m); else { sc.score += 5; floatText(m.x, m.y - 90, '-1', '#fff'); }
    }
    sc.mons = sc.mons.filter(m => m.state === 'alive');
  }
  const stageClear = (sc, boss) => {
    sc.cleared = sc.S.no; sc.b = { mode: 'clear', t: 1.8 }; sc.score += boss ? 500 : 100 + sc.S.no * 10;
    sc.hearts = boss ? MAXH : Math.min(MAXH, sc.hearts + 1); sfx.win(); burst(W / 2, 500, '#ffd84a', 50, 800);
  };
  function monStep(sc, S, dt, ms) {
    sc.spawnT -= dt;
    const alive = sc.mons.length;
    if (sc.spawned < S.count && alive < S.alive && sc.spawnT <= 0) { sc.spawnT = S.every * rand(0.8, 1.2); spawnMon(sc, S); }
    updateMons(sc, dt, ms);
    if (sc.spawned >= S.count && sc.mons.length === 0 && sc.hearts > 0) stageClear(sc, false);
  }
  function bossStep(sc, S, dt, ms) {
    sc.hurt = Math.max(0, sc.hurt - dt);
    if (sc.defeatT > 0) { sc.defeatT -= dt; if (sc.defeatT <= 0) stageClear(sc, true); return; }
    const bp = bossPos(sc), BSIZE = 710 * S.scale;
    if (sc.bIntro > 0) sc.bIntro -= dt;
    // 후반 보스는 졸개 몬스터를 불러냄
    if (S.minions && sc.bIntro <= 0) { sc.minT -= dt; if (sc.minT <= 0) { sc.minT = S.minions; if (sc.mons.length < 2) { spawnMon(sc, { life: 7 }, ['bat', 'ghost', 'skeleton', 'spider']); } } }
    updateMons(sc, dt, ms);
    if (!sc.atk && sc.bIntro <= 0) {
      sc.atkT -= dt;
      if (sc.atkT <= 0) {
        if (Math.random() < 0.6) {
          const bodyOn = !quiet && input.bodyMode && input.body && input.body.ok; // 전신 모드: 좌/우 절반만 (한 걸음이면 피할 수 있게), 경고 시간도 조금 더 줌
          const zs = bodyOn ? [{ x: 0, w: W * 0.48 }, { x: W * 0.52, w: W * 0.48 }] : quiet && input.bodyMode ? [{ x: 0, w: W * 0.45 }, { x: W * 0.55, w: W * 0.45 }] /* 층간소음: 가운데 구역은 팔만으로 피하기 어려워 뺌 */ : [{ x: 0, w: W * 0.45 }, { x: W * 0.55, w: W * 0.45 }, { x: W * 0.3, w: W * 0.4 }];
          const wt = S.warn + (bodyOn || (quiet && input.bodyMode) ? 0.5 : 0); sc.atk = { type: 'zone', t: wt, max: wt, z: zs[randInt(0, zs.length - 1)], body: bodyOn };
        }
        else sc.atk = { type: 'guard', t: S.warn + 0.3, max: S.warn + 0.3 };
        sfx.tick();
      }
    }
    if (sc.atk) {
      const a = sc.atk; a.t -= dt;
      if (a.t <= 0) {
        if (a.type === 'zone') {
          const inZone = a.body ? (input.body && input.body.ok && input.body.x >= a.z.x && input.body.x <= a.z.x + a.z.w) : input.hands.some(h => h.x >= a.z.x && h.x <= a.z.x + a.z.w && h.y > 220);
          if (inZone) hurtPlayer(sc, '맞았다! ❤️-1');
          else { sc.score += 20; floatText(W / 2, 330, '피했다! +20', '#8ce99a'); sfx.good(); }
        } else if (sc.clock - sc.lastGrab < 0.35) { sc.score += 40; floatText(W / 2, 330, '막았다! +40', '#8ce99a'); sfx.good(); burst(bp.x, bp.y, '#8ce99a', 24, 600); }
        else hurtPlayer(sc, '맞았다! ❤️-1');
        sc.atk = null; sc.atkT = S.atk * rand(0.85, 1.2);
      }
    }
    // 보스 공격: 칼날을 대고만 있으면 피해가 없음. 빠르게(초당 700px 이상) 260px 이상 보스 위를 지나가야 한 번 맞고,
    // 한 번 휘두르면 한 번만 맞음. 세게 휘두를수록 피해가 커짐 (6 / 10 / 16).
    for (const mo of ms) {
      const k = sc.knife.get(mo.h.id); if (!k) continue;
      let sw = sc.swing.get(mo.h.id); if (!sw) { sw = { travel: 0, lock: false }; sc.swing.set(mo.h.id, sw); }
      if (!bladeOverlap(k, bp.x, bp.y, BSIZE * 0.34 + (sc.aura ? auraHitR(sc) * 0.5 : 0))) { sw.travel = 0; sw.lock = false; continue; }
      if (mo.speed < 700) { sw.travel = 0; if (mo.speed < 400) sw.lock = false; continue; } // 천천히 문지르기·대고 있기는 무효
      if (sw.lock || sc.bIntro > 0) continue;
      sw.travel += Math.hypot(k.tx - k.ptx, k.ty - k.pty);
      if (sw.travel < 260) continue;
      sw.lock = true; sw.travel = 0;
      const big = mo.speed > 1800, mid = mo.speed > 1200, dmg = big ? 16 : mid ? 10 : 6;
      sc.hp -= dmg; sc.hurt = 0.22; sc.score += dmg * 3; sc.count++; sc.combo++; sc.best = Math.max(sc.best, sc.combo);
      floatText(bp.x + rand(-80, 80), bp.y - 120, (big ? '강타! -' : '-') + dmg, big ? '#ff9f43' : '#ffe066'); burst(k.tx, k.ty, SWORDS[swordTier(sc)].spark, big ? 18 : 10, 450); sfx.swordHit(SWORDS[swordTier(sc)].kind);
      if (sc.hp <= 0) { sc.defeatT = 2.6; sc.atk = null; sc.mons = []; fx('obj_smoke', bp.x, bp.y, BSIZE * 0.7, 0, 1.0); burst(bp.x, bp.y, '#ffd84a', 70, 900); sfx.win(); break; }
    }
  }
  const sc = gameShell(app, {
    backTo: 'move', hero: 'chr_boss', heroH: 380, title: '몬스터전', titleIcon: 'chr_boss', desc: '20스테이지! 칼로 몬스터를 베고 보스를 물리쳐요', previewStep: (sc, dt) => { sc.steps = BATTLE_STEPS; sc.killUnit = '마리'; previewStep(sc, dt); }, previewDraw, unit: '처치·타격', noTimer: true,
    rules: () => [['공격', sc.cls === 'mage' ? '손을 크게 휘둘러 마법 오라로 베기' : '팔 크게 휘두르기'], ['방어', input.bodyMode ? '팔 X자' : '주먹 쥐기'], ['피하기', input.bodyMode && !quiet ? '빨간 구역 밖으로 몸 피하기' : quiet ? '빨간 구역에서 팔 빼기 (발은 그대로)' : '빨간 구역에서 손 빼기'], ['필살기', '팔을 벌리고 박수 3번 (한 게임에 3번만!)']],
    descLines: ['칼은 손잡이를 잡고 휘둘러요 — 칼날에 닿으면 베어져요', '몬스터를 오래 두면 공격해요! 하트가 줄어요 (하트 5개)', quiet ? '5스테이지마다 보스! 빨간 구역에서는 팔을 빼고, 방어 신호엔 주먹 ✊ 또는 양팔 X자' : '5스테이지마다 보스! 빨간 구역은 피하고(손 모드: 손 / 전신 모드: 몸), 방어 신호엔 주먹 ✊ 또는 양팔 X자'],
    duration: 7200, range: { lo: 0.16, hi: 0.84 }, star1: 0, star2: 0, star3: 0,
    stars: (sc) => (sc.cleared || 0) >= 20 ? 3 : (sc.cleared || 0) >= 10 ? 2 : (sc.cleared || 0) >= 5 ? 1 : 0,
    extraButtons: (sc) => [['warrior', '전사', '칼을 휘둘러요', 'chr_warrior', 150], ['mage', '마법사', '손에서 마법이 나가요', 'chr_mage', 1370]].map(([id, label, desc, imgName, x]) => new Button({
      x, y: 255, w: 400, h: 390, label, dwellTime: 1.2, onClick: () => setClass(sc, id),
      draw(g, b) {
        const on = sc.cls === id; rr(g, b.x, b.y, b.w, b.h, 40); g.fillStyle = on ? 'rgba(255,214,64,.30)' : 'rgba(8,12,40,.55)'; g.fill(); g.lineWidth = on ? 10 : 5; g.strokeStyle = on ? '#ffd43b' : 'rgba(255,255,255,.55)'; g.stroke();
        const im = img(imgName); if (im) { const hh = 250, ww = im.naturalWidth * hh / im.naturalHeight, k = Math.min(1, (b.w - 40) / ww); g.drawImage(im, b.x + b.w / 2 - ww * k / 2, b.y + 20 + (hh - hh * k) / 2, ww * k, hh * k); }
        shadowText(g, label, b.x + b.w / 2, b.y + 300, 56, on ? '#ffe066' : '#fff'); text(g, desc, b.x + b.w / 2, b.y + 355, 28, 'rgba(255,255,255,.9)', 'center', 700);
        if (on) { rr(g, b.x + b.w / 2 - 60, b.y - 20, 120, 40, 20); g.fillStyle = '#ffd43b'; g.fill(); text(g, '선택됨', b.x + b.w / 2, b.y + 2, 26, '#3d2c00', 'center', 900); }
      },
    })),
    init(sc) { resetMotion(); Object.assign(sc, { swing: new Map(), lastIdx: 0, kills: 0, steps: BATTLE_STEPS, killUnit: '마리', stage: 0, cleared: 0, hearts: MAXH, clock: 0, flash: 0, cd: new Map(), lastGrab: -9, pieces: [], knife: new Map(), stars: SPELL_STARS, sp: newSpell() }); beginStage(sc); },
    step(sc, dt) {
      sc.clock += dt; sc.flash = Math.max(0, sc.flash - dt); sc.invuln = Math.max(0, (sc.invuln || 0) - dt);
      if (input.hands.some(h => h.grab) || (input.bodyMode && input.body && input.body.guard)) sc.lastGrab = sc.clock;
      for (const p of sc.pieces) { if (!p.still) { p.vy += G * 0.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; } p.life -= dt; }
      sc.pieces = sc.pieces.filter(p => p.life > 0);
      const ms = motion(); for (const m of ms) knifeUpdate(sc, m, dt);
      swordWatch(sc);
      const S = sc.S, spellNow = updateSpell(sc, dt, sc.b.mode === 'fight' && !(sc.defeatT > 0), ms);
      if (spellNow === 'explode') castSpell(sc);
      if (sc.b.mode !== 'fight') {
        sc.b.t -= dt;
        if (sc.b.t <= 0) {
          if (sc.b.mode === 'intro') sc.b.mode = 'fight';
          else { sc.stage++; if (sc.stage >= TOTAL_STAGES) { const bonus = sc.stars * 300; sc.score += sc.hearts * 100 + bonus; sc.doneTitle = '대승리! 20스테이지를 모두 깼어요' + (bonus ? ' (남은 필살기 보너스 +' + bonus + ')' : ''); sc.finish(); } else beginStage(sc); }
        }
        return;
      }
      if (S.boss) bossStep(sc, S, dt, ms); else monStep(sc, S, dt, ms);
    },
    draw(g, sc, t) {
      if (sc.flash > 0) { g.fillStyle = `rgba(255,60,60,${sc.flash * 0.55})`; g.fillRect(0, 0, W, H); }
      const S = sc.S, BSIZE = 710 * (S.scale || 1);
      drawSpell(g, sc.sp, t); // 마법진은 몬스터 뒤에 깔림
      for (const m of sc.mons) {
        const sc2 = Math.min(1, m.age * 4), warn = m.life < 1.1, bob = Math.sin(sc.clock * 4 + m.ph) * 6;
        g.save(); if (warn) g.translate(Math.sin(sc.clock * 70) * 6, 0);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(m.x, m.by + m.h * 0.45, m.h * 0.3 * sc2, 14, 0, 0, 7); g.fill();
        sprite(g, 'mon_' + m.type + '_' + (m.hurt > 0 ? 'hit' : 'idle'), m.x, m.y + bob, m.h * sc2 * (warn ? 1.12 : 1) * monK(m.type, m.hurt > 0 ? 'hit' : 'idle'), { rot: Math.sin(sc.clock * 5 + m.ph) * 0.06 });
        g.restore();
        const k = clamp(m.life / m.max, 0, 1);
        rr(g, m.x - 60, m.y - m.h * 0.62, 120, 12, 6); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
        rr(g, m.x - 58, m.y - m.h * 0.62 + 2, 116 * k, 8, 4); g.fillStyle = k > 0.4 ? '#8ce99a' : '#ff6b6b'; g.fill();
        if (m.hpMax > 1) { const sp = m.hpMax > 4 ? 22 : 30, fs = m.hpMax > 4 ? 22 : 26; for (let i = 0; i < m.hpMax; i++) text(g, '♥', m.x + (i - (m.hpMax - 1) / 2) * sp, m.y - m.h * 0.62 - 22, fs, i < m.hp ? '#ff6b81' : 'rgba(255,255,255,.3)', 'center'); }
        if (warn) text(g, '❗', m.x, m.y - m.h * 0.62 - 56, 54, '#fff', 'center');
      }
      for (const p of sc.pieces) { g.save(); g.globalAlpha = Math.min(1, p.life / 0.4); g.translate(p.x, p.y); g.rotate(p.rot); sprite(g, p.name, 0, 0, p.h); g.restore(); }
      if (S.boss && sc.b.mode !== 'intro') {
        const bp = bossPos(sc);
        if (sc.atk && sc.atk.type === 'zone') {
          const a = sc.atk, k = 1 - a.t / a.max;
          g.fillStyle = `rgba(255,50,50,${0.18 + 0.22 * Math.abs(Math.sin(t * 10))})`; g.fillRect(a.z.x, 220, a.z.w, H - 220);
          g.strokeStyle = 'rgba(255,90,90,.9)'; g.lineWidth = 8; g.setLineDash([30, 20]); g.strokeRect(a.z.x + 4, 224, a.z.w - 8, H - 228); g.setLineDash([]);
          shadowText(g, a.body ? '⚠ 몸을 피하세요!' : quiet && input.bodyMode ? '⚠ 팔을 빼세요!' : '⚠ 손을 빼세요!', a.z.x + a.z.w / 2, 620, 90, '#fff');
          rr(g, a.z.x + a.z.w / 2 - 200, 700, 400 * (1 - k), 14, 7); g.fillStyle = '#ff6b6b'; g.fill();
        }
        if (sc.atk && sc.atk.type === 'guard') {
          const a = sc.atk, k = a.t / a.max;
          g.save(); g.globalAlpha = 0.25 + 0.25 * Math.abs(Math.sin(t * 9)); g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(bp.x, bp.y, BSIZE * 0.42, 0, 7); g.fill(); g.restore();
          shadowText(g, input.bodyMode ? '방어! 팔 X자' : '방어! 주먹 쥐기', W / 2, 840, 80, '#ffe066');
          rr(g, W / 2 - 300, 910, 600 * k, 14, 7); g.fillStyle = '#ffd43b'; g.fill();
        }
        g.save(); const dead = sc.defeatT > 0 || sc.hp <= 0, pose = dead ? 'boss_dead' : sc.atk ? 'boss_attack' : 'boss_idle', im = img(pose), hh = im ? im.naturalHeight * S.scale * (pose === 'boss_attack' ? 1.35 : pose === 'boss_dead' ? 1.15 : 1) : 300;
        if (dead) g.globalAlpha = Math.min(1, Math.max(0, sc.defeatT / 0.8)); else if (sc.bIntro > 0) g.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(t * 8));
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(bp.x, bp.y + 190 * S.scale + 40, BSIZE * 0.4, 22, 0, 0, 7); g.fill();
        if (sc.hurt > 0) g.filter = 'brightness(1.9) saturate(.7)';
        sprite(g, pose, bp.x + (sc.hurt > 0 ? Math.sin(t * 80) * 14 : 0), bp.y + (dead ? 40 : 0), hh, { hue: S.hue, rot: dead ? 0 : Math.sin(sc.clock * 2) * 0.03 });
        g.filter = 'none'; g.restore();
        // 졸개 몬스터는 보스 위에 그림
        for (const m of sc.mons) sprite(g, 'mon_' + m.type + '_' + (m.hurt > 0 ? 'hit' : 'idle'), m.x, m.y, m.h * Math.min(1, m.age * 4) * monK(m.type, m.hurt > 0 ? 'hit' : 'idle'));
      }
      const sw = SWORDS[swordTier(sc)];
      if (!sc.aura) drawTrails(g, sw.trail); drawKnives(g, sc); // 마법사는 drawKnives가 오라와 빛 띠를 그림
      // HUD
      if (S.boss && sc.b.mode !== 'intro') {
        const bw = 760, x0 = W / 2 - bw / 2, ratio = Math.max(0, sc.hp / S.hp);
        rr(g, x0, 150, bw, 36, 18); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
        if (ratio > 0) { rr(g, x0 + 4, 154, (bw - 8) * ratio, 28, 14); g.fillStyle = ratio > 0.4 ? '#ff6b6b' : '#ff922b'; g.fill(); }
        text(g, `스테이지 ${S.no}/${TOTAL_STAGES} · ${S.sub}`, W / 2, 125, 40, '#fff', 'center');
      } else if (!S.boss) {
        text(g, `스테이지 ${S.no}/${TOTAL_STAGES} · ${S.sub}`, W / 2, 110, 44, '#fff', 'center');
        text(g, `남은 몬스터 ${S.count - sc.spawned + sc.mons.length}`, W / 2, 165, 36, '#ffe066', 'center');
      }
      for (let i = 0; i < MAXH; i++) text(g, '❤', 330 + i * 56, 70, 52, i < sc.hearts ? '#ff4d6d' : 'rgba(255,255,255,.25)', 'center');
      drawSwordHud(g, sc);
      drawSpellHud(g, sc, t);
      sprite(g, sc.cls === 'mage' ? 'chr_mage' : 'chr_warrior', 120, 985, 190); // 내 직업 초상화
      if (sc.b.mode === 'intro') { shadowText(g, S.title, W / 2, 420, 120, S.boss ? '#ff8a8a' : '#ffe066'); shadowText(g, S.sub, W / 2, 540, 70, '#fff'); }
      if (sc.b.mode === 'clear') shadowText(g, S.boss ? '보스 격파! 🎉' : '스테이지 클리어! 🎉', W / 2, 480, 110, '#8ce99a');
      drawSpellFlash(g, sc.sp); // 섬광은 맨 위
    },
  });
  sc.cls = 'warrior'; sc.aura = false; sc.auraScale = 1; // 기본은 전사. 시작 화면에서 마법사로 바꿀 수 있음
  // 보스 스테이지에서는 보스 전용 배경(마왕의 성)으로 바뀜
  Object.defineProperty(sc, 'bgName', { configurable: true, get: () => ((sc.phase === 'play' || sc.phase === 'count') && sc.S && sc.S.boss ? 'bg_bossarena' : undefined) });
  return sc;
}

// ───────────────────────── 3. 동작 미션 (전신 인식) ─────────────────────────
const usePose = () => input.mode === 'camera' && pose.ready && !!pose.lm;
// 손 위치 목록: 전신 모드면 손목, 아니면 인식된 손
function points() {
  if (usePose()) { const out = []; for (const i of [15, 16]) { const j = joint(i); if (j && j.v > 0.4) out.push({ x: j.x, y: j.y }); } return out; }
  return input.hands.map(h => ({ x: h.x, y: h.y }));
}
const isFist = (h) => h.fist || (h.id === 'mouse' && h.grab);
const torsoLen = () => { const a = pose.lm; return Math.abs((a[11].y + a[12].y) / 2 - (a[23].y + a[24].y) / 2) || 0.2; };
const holdProg = (m, ok, dt, need) => { m.data.hold = ok ? (m.data.hold || 0) + dt : Math.max(0, (m.data.hold || 0) - dt * 2); return clamp(m.data.hold / need, 0, 1); };

export const MISSIONS = {
  // ── 전신 인식 미션 ──
  squat: { icon: '🏋️', title: '스쿼트 3번! 앉았다 일어나요', time: 14, pose: true,
    update(m) {
      if (!visible(11, 12, 23, 24, 25, 26)) return m.prog;
      const a = pose.lm, r = ((a[25].y + a[26].y) / 2 - (a[23].y + a[24].y) / 2) / torsoLen();
      m.data.r = r;
      if (!m.data.down && r < 0.72) m.data.down = true;
      else if (m.data.down && r > 0.98) { m.data.down = false; m.data.reps = (m.data.reps || 0) + 1; sfx.tick(); }
      return ((m.data.reps || 0) + (m.data.down ? 0.5 : 0)) / 3;
    }, hint: (m) => `${m.data.reps || 0} / 3  ${m.data.down ? '⬆ 일어나요!' : '⬇ 앉아요!'}` },
  jump: { icon: '🦘', title: '점프 3번! 높이 뛰어요', time: 14, pose: true,
    update(m, dt) {
      if (!visible(11, 12, 23, 24)) return m.prog;
      const a = pose.lm, hy = (a[23].y + a[24].y) / 2, L = torsoLen();
      if (m.data.base === undefined) m.data.base = hy;
      const up = m.data.base - hy;
      if (!m.data.air && up > 0.32 * L) { m.data.air = true; m.data.reps = (m.data.reps || 0) + 1; sfx.tick(); }
      else if (m.data.air && up < 0.1 * L) m.data.air = false;
      if (!m.data.air) m.data.base += (hy - m.data.base) * Math.min(1, dt * 1.5); // 천천히 기준 높이 갱신
      return (m.data.reps || 0) / 3;
    }, hint: (m) => `${m.data.reps || 0} / 3  점프!` },
  armsUp: { icon: '🙌', title: '만세! 두 손을 머리 위로', time: 9, pose: true,
    update(m, dt) {
      if (!visible(0, 15, 16)) return m.prog;
      const a = pose.lm; return holdProg(m, a[15].y < a[0].y && a[16].y < a[0].y, dt, 0.7);
    },
    draw(g) { const y = (pose.lm ? pose.lm[0].y * H : 300); g.save(); g.strokeStyle = 'rgba(255,230,100,.8)'; g.lineWidth = 6; g.setLineDash([24, 16]); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.restore(); text(g, '⬆ 이 선보다 위로!', W / 2, y - 30, 40, '#ffe066', 'center'); } },
  jacks: { icon: '⭐', title: '팔벌려뛰기 3번! 팔다리를 쫙', time: 15, pose: true,
    update(m) {
      if (!visible(11, 12, 15, 16, 27, 28)) return m.prog;
      const a = pose.lm, sw = Math.abs(a[11].x - a[12].x) || 0.1, ad = Math.abs(a[27].x - a[28].x), sy = (a[11].y + a[12].y) / 2;
      const open = a[15].y < sy && a[16].y < sy && ad > 1.7 * sw, closed = a[15].y > sy && a[16].y > sy && ad < 1.35 * sw;
      if (!m.data.open && open) { m.data.open = true; m.data.reps = (m.data.reps || 0) + 1; sfx.tick(); }
      else if (m.data.open && closed) m.data.open = false;
      return (m.data.reps || 0) / 3;
    }, hint: (m) => `${m.data.reps || 0} / 3  ${m.data.open ? '모아요!' : '벌려요!'}` },
  oneLeg: { icon: '🦩', title: '한 발로 서요! 1.5초 버텨요', time: 10, pose: true,
    update(m, dt) {
      if (!visible(11, 12, 23, 24, 27, 28)) return m.prog;
      const a = pose.lm; return holdProg(m, Math.abs(a[27].y - a[28].y) > 0.35 * torsoLen(), dt, 1.5);
    } },
  tpose: { icon: '✈️', title: '양팔을 옆으로 벌려요! (비행기 자세)', time: 9, pose: true,
    update(m, dt) {
      if (!visible(11, 12, 15, 16)) return m.prog;
      const a = pose.lm, sw = Math.abs(a[11].x - a[12].x) || 0.1, spread = Math.abs(a[15].x - a[16].x);
      return holdProg(m, spread > 2.1 * sw && Math.abs(a[15].y - a[11].y) < 1.1 * sw && Math.abs(a[16].y - a[12].y) < 1.1 * sw, dt, 0.7); // 아이들도 할 수 있게 완화(팔이 조금 처져도 됨)
    } },
  // ── 손(또는 손목)으로 하는 미션: 전신 모드·손 모드 공용 ──
  clap: { icon: '👏', title: '박수 3번! 짝짝짝', time: 11,
    update(m) {
      const p = points(); if (p.length < 2) return m.prog;
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (!m.data.near && d < 230) { m.data.near = true; m.data.claps = (m.data.claps || 0) + 1; sfx.tick(); burst((p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2, '#ffd43b', 14, 400); }
      else if (m.data.near && d > 520) m.data.near = false;
      return (m.data.claps || 0) / 3;
    }, hint: (m) => `${m.data.claps || 0} / 3` },
  wave: { icon: '👋', title: '손을 좌우로 크게 흔들어요!', time: 10,
    update(m) {
      const p = points(); m.data.last = m.data.last || [];
      p.forEach((q, i) => { const l = m.data.last[i]; if (l) { const dx = Math.abs(q.x - l.x); if (dx < 400) m.data.acc = (m.data.acc || 0) + dx; } m.data.last[i] = q; });
      return (m.data.acc || 0) / 3400;
    } },
  touch3: { icon: '🎈', title: '풍선 3개를 터치!', time: 10,
    init(m) { m.data.b = []; const p = points(); const cols = shuffle([...Array(20).keys()]); for (let i = 0; i < 3; i++) { let x, y, k = 0; do { x = rand(300, W - 300); y = rand(380, 860); k++; } while (k < 30 && (p.some(q => Math.hypot(q.x - x, q.y - y) < 320) || m.data.b.some(b => Math.hypot(b.x - x, b.y - y) < 340))); m.data.b.push({ c: cols[i], x, y, on: true }); } },
    update(m) {
      const p = points();
      for (const b of m.data.b) if (b.on && p.some(q => Math.hypot(q.x - b.x, q.y - b.y) < 120)) { b.on = false; fx('obj_bln_' + b.c + '_pop', b.x, b.y - 20, 320, 0, 0.6); sfx.pop(); } // 같은 색 풍선이 터지는 그림
      return m.data.b.filter(b => !b.on).length / 3;
    },
    draw(g, m, t) { for (const b of m.data.b) if (b.on) sprite(g, 'obj_bln_' + b.c, b.x, b.y + 40 + Math.sin(t * 4 + b.x) * 8, 300, { rot: Math.sin(t * 2 + b.x) * 0.05 }); } }, // 풍선 몸통이 터치 위치에 오도록 끈 길이만큼 아래로
  // ── 손 인식 전용(전신이 안 잡힐 때 대체) ──
  up: { icon: '🙌', title: '만세! 두 손을 높이 올려요', time: 9,
    update(m, dt) { const h = input.hands; return holdProg(m, h.length >= 2 && h.every(q => q.y < 300), dt, 0.7); },
    draw(g) { g.fillStyle = 'rgba(255,230,100,.18)'; g.fillRect(0, 200, W, 140); text(g, '⬆ 이 띠 안으로 두 손!', W / 2, 270, 40, '#ffe066', 'center'); } },
  wide: { icon: '↔️', title: '양손을 활짝 벌려요!', time: 9,
    update(m, dt) { const h = input.hands; return holdProg(m, h.length >= 2 && Math.min(...h.map(q => q.x)) < 600 && Math.max(...h.map(q => q.x)) > W - 600, dt, 0.6); },
    draw(g) { for (const x of [330, W - 330]) { g.fillStyle = 'rgba(255,230,100,.2)'; g.beginPath(); g.arc(x, 600, 200, 0, 7); g.fill(); } } },
  fist: { icon: '✊', title: '주먹 꽉! 그리고 손 활짝! (2번)', time: 12,
    update(m, dt) {
      const h = input.hands; if (!h.length) return m.prog;
      const fist = h.some(isFist), open = h.every(q => !isFist(q) && !q.grab);
      const st = m.data.st || 0;
      if (st === 0 && fist) { m.data.t = (m.data.t || 0) + dt; if (m.data.t > 0.35) { m.data.st = 1; m.data.t = 0; sfx.tick(); } } else if (st === 0) m.data.t = 0;
      else if (st === 1 && open) { m.data.t = (m.data.t || 0) + dt; if (m.data.t > 0.35) { m.data.st = 0; m.data.t = 0; m.data.cyc = (m.data.cyc || 0) + 1; sfx.tick(); } } else if (st === 1) m.data.t = 0;
      return ((m.data.cyc || 0) + (st === 1 ? 0.5 : 0)) / 2;
    },
    draw(g, m) { text(g, (m.data.st || 0) === 0 ? '✊' : '🖐', W / 2, 640, 260, '#fff', 'center'); } },
};
// ── 새 미션 (전신 인식). quiet: true = 뛰거나 쿵쿵거리지 않는 조용한 동작 → 층간소음 모드에도 나옴 ──
const shW = () => Math.abs(pose.lm[11].x - pose.lm[12].x) || 0.1; // 어깨너비(거리에 상관없이 크기를 재는 기준)
Object.assign(MISSIONS, {
  legsWide: { icon: '🦵', title: '다리를 쭉 벌려요! (뛰지 말고 천천히)', time: 11, quiet: true,
    update(m, dt) { if (!visible(11, 12, 27, 28)) return m.prog; const a = pose.lm; return holdProg(m, Math.abs(a[27].x - a[28].x) > 1.6 * shW(), dt, 1.0); } },
  armsOpenClose: { icon: '↔️', title: '팔을 벌렸다 모아요 (3번)', time: 14, quiet: true,
    update(m) {
      if (!visible(11, 12, 15, 16)) return m.prog; const a = pose.lm, spread = Math.abs(a[15].x - a[16].x), sw = shW();
      if (!m.data.open && spread > 2.0 * sw) m.data.open = true;
      else if (m.data.open && spread < 1.0 * sw) { m.data.open = false; m.data.reps = (m.data.reps || 0) + 1; sfx.tick(); }
      return ((m.data.reps || 0) + (m.data.open ? 0.5 : 0)) / 3;
    }, hint: (m) => (m.data.reps || 0) + ' / 3  ' + (m.data.open ? '모아요!' : '벌려요!') },
  pray: { icon: '🙏', title: '두 손을 가슴 앞에 모아요', time: 9, quiet: true,
    update(m, dt) { if (!visible(11, 12, 15, 16)) return m.prog; const a = pose.lm, sw = shW(), sy = (a[11].y + a[12].y) / 2, wy = (a[15].y + a[16].y) / 2, d = Math.abs(a[15].x - a[16].x) + Math.abs(a[15].y - a[16].y); return holdProg(m, d < 0.9 * sw && wy > sy && wy < sy + 2.4 * sw, dt, 1.2); } },
  handUpR: { icon: '✋', title: '오른손만 번쩍 들어요', time: 9, quiet: true,
    update(m, dt) { if (!visible(0, 11, 12, 15, 16)) return m.prog; const a = pose.lm, sy = (a[11].y + a[12].y) / 2; return holdProg(m, a[16].y < a[0].y && a[15].y > sy, dt, 0.8); } },
  handUpL: { icon: '🤚', title: '왼손만 번쩍 들어요', time: 9, quiet: true,
    update(m, dt) { if (!visible(0, 11, 12, 15, 16)) return m.prog; const a = pose.lm, sy = (a[11].y + a[12].y) / 2; return holdProg(m, a[15].y < a[0].y && a[16].y > sy, dt, 0.8); } },
  bow: { icon: '🙇', title: '인사해요! 허리를 숙여요', time: 10, quiet: true,
    update(m, dt) { if (!visible(0, 11, 12, 23, 24)) return m.prog; const a = pose.lm, sy = (a[11].y + a[12].y) / 2; return holdProg(m, (sy - a[0].y) / torsoLen() < 0.18, dt, 0.7); } },
  sideBend: { icon: '🤸', title: '몸을 양옆으로 기울여요 (양쪽)', time: 13, quiet: true,
    update(m) {
      if (!visible(11, 12)) return m.prog; const a = pose.lm, tilt = (a[11].y - a[12].y) / shW();
      if (tilt > 0.3 && !m.data.a) { m.data.a = true; sfx.tick(); } if (tilt < -0.3 && !m.data.b) { m.data.b = true; sfx.tick(); }
      return ((m.data.a ? 1 : 0) + (m.data.b ? 1 : 0)) / 2;
    }, hint: (m) => (m.data.a ? '✔' : '○') + ' 한쪽   ' + (m.data.b ? '✔' : '○') + ' 반대쪽' },
  armCircles: { icon: '🔄', title: '팔을 크게 돌려요 (2바퀴)', time: 14, quiet: true,
    update(m) {
      if (!visible(11, 12, 15, 16)) return m.prog; const a = pose.lm, sw = shW(); m.data.acc = m.data.acc || [0, 0]; m.data.last = m.data.last || [null, null];
      [[11, 15], [12, 16]].forEach(([s, wi], i) => { // 어깨를 중심으로 손목이 도는 각도를 더함 (왔다 갔다 하면 상쇄됨)
        const dx = a[wi].x - a[s].x, dy = a[wi].y - a[s].y; if (Math.hypot(dx, dy) < 0.8 * sw) { m.data.last[i] = null; return; }
        const ang = Math.atan2(dy, dx); if (m.data.last[i] !== null) { let d = ang - m.data.last[i]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 1.2) m.data.acc[i] += d; } m.data.last[i] = ang;
      });
      return Math.max(Math.abs(m.data.acc[0]), Math.abs(m.data.acc[1])) / (4 * Math.PI);
    } },
  crossArms: { icon: '🙅', title: '팔을 가슴 앞에서 X자로 교차해요', time: 9, quiet: true,
    update(m, dt) { if (!visible(11, 12, 15, 16)) return m.prog; const a = pose.lm, sw = shW(), sy = (a[11].y + a[12].y) / 2; return holdProg(m, (a[15].x - a[16].x) * (a[11].x - a[12].x) < 0 && [15, 16].every(i => a[i].y > sy - 0.6 * sw && a[i].y < sy + 1.9 * sw), dt, 0.8); } },
  flamingo: { icon: '🦩', title: '한 발로 서서 팔을 벌려요 (1.5초)', time: 12, quiet: true,
    update(m, dt) { if (!visible(11, 12, 15, 16, 27, 28)) return m.prog; const a = pose.lm, sw = shW(); return holdProg(m, Math.abs(a[27].y - a[28].y) > 0.35 * torsoLen() && Math.abs(a[15].x - a[16].x) > 2.1 * sw && Math.abs(a[15].y - a[11].y) < 1.1 * sw && Math.abs(a[16].y - a[12].y) < 1.1 * sw, dt, 1.5); } },
  attention: { icon: '🧍', title: '차렷! 곧게 서서 팔을 내려요', time: 9, quiet: true,
    update(m, dt) { if (!visible(11, 12, 15, 16, 23, 24, 27, 28)) return m.prog; const a = pose.lm, sw = shW(), hy = (a[23].y + a[24].y) / 2; return holdProg(m, a[15].y > hy - 0.3 * sw && a[16].y > hy - 0.3 * sw && Math.abs(a[27].x - a[28].x) < 1.4 * sw, dt, 1.5); } },
  // ── 소리가 날 수 있는 동작: 일반 모드에만 나옴 ──
  highKnees: { icon: '🏃', title: '무릎을 높이 들어요 (제자리 걷기 6번)', time: 14, quiet: false,
    update(m) {
      if (!visible(11, 12, 23, 24, 25, 26)) return m.prog; const a = pose.lm, L = torsoLen(); m.data.up = m.data.up || [false, false];
      [[23, 25], [24, 26]].forEach(([h, k], i) => { const r = (a[k].y - a[h].y) / L; if (!m.data.up[i] && r < 0.6) { m.data.up[i] = true; m.data.reps = (m.data.reps || 0) + 1; sfx.tick(); } else if (m.data.up[i] && r > 0.9) m.data.up[i] = false; });
      return (m.data.reps || 0) / 6;
    }, hint: (m) => (m.data.reps || 0) + ' / 6' },
  clapOverhead: { icon: '👏', title: '머리 위에서 박수 3번', time: 13, quiet: false,
    update(m) {
      if (!visible(0, 11, 12, 15, 16)) return m.prog; const a = pose.lm, d = Math.abs(a[15].x - a[16].x), sw = shW(), up = a[15].y < a[0].y && a[16].y < a[0].y;
      if (!m.data.near && up && d < 0.8 * sw) { m.data.near = true; m.data.claps = (m.data.claps || 0) + 1; sfx.tick(); } else if (m.data.near && d > 1.8 * sw) m.data.near = false;
      return (m.data.claps || 0) / 3;
    }, hint: (m) => (m.data.claps || 0) + ' / 3' },
});
for (const k of ['squat', 'armsUp', 'oneLeg', 'tpose', 'wave', 'touch3']) MISSIONS[k].quiet = true; // 기존 미션 중 조용한 것
// 일반 모드: 전체 22가지 / 층간소음 모드: 조용한 17가지 (점프·팔벌려뛰기·박수·무릎 높이 들기·머리 위 박수는 제외)
const POSE_ALL = ['squat', 'jump', 'armsUp', 'jacks', 'oneLeg', 'tpose', 'clap', 'wave', 'touch3', 'legsWide', 'armsOpenClose', 'pray', 'handUpR', 'handUpL', 'bow', 'sideBend', 'armCircles', 'crossArms', 'flamingo', 'attention', 'highKnees', 'clapOverhead'];
const POSE_QUIET = POSE_ALL.filter(k => MISSIONS[k].quiet);
const HAND_ALL = ['up', 'wide', 'clap', 'fist', 'wave', 'touch3'], HAND_QUIET = HAND_ALL.filter(k => k !== 'clap'); // 손 인식만 될 때의 대체 미션

export function createMissionScene(app, quiet = false) {
  const nextMission = (sc) => {
    if (!sc.bag.length) sc.bag = shuffle([...(sc.poseOn ? (quiet ? POSE_QUIET : POSE_ALL) : (quiet ? HAND_QUIET : HAND_ALL))]);
    const def = MISSIONS[sc.bag.pop()], scale = 1 - Math.min(0.35, sc.count * 0.04);
    sc.m = { def, t: def.time * scale, max: def.time * scale, prog: 0, data: {}, state: 'play', rest: 0 };
    def.init && def.init(sc.m);
  };
  const sc = gameShell(app, {
    backTo: 'move', hero: quiet ? 'mon_ghost_idle' : 'chr_mission', heroH: 380, title: quiet ? '조용한 동작 미션' : '동작 미션', titleIcon: quiet ? 'mon_ghost_idle' : 'gm_dumbbell', desc: '나오는 동작을 몸으로 따라 해요', unit: '성공한 미션',
    rules: quiet ? [['조용히', '뛰거나 쿵쿵거리는 동작은 안 나와요'], ['따라 하기', '화면에 나오는 동작']] : [['따라 하기', '화면에 나오는 동작 (22가지)']],
    descLines: ['전신 모드: 카메라에서 2~3걸음 떨어져 온몸이 보이게 서요', '스쿼트·점프·팔벌려뛰기·박수·풍선 터치 같은 미션이 나와요', '시간 안에 성공하면 점수! 연속 성공하면 보너스!'],
    duration: 70, range: { lo: 0.12, hi: 0.88 }, star1: 400, star2: 800, star3: 1200,
    onEnter() { pose.active = input.mode === 'camera'; initPose(); },
    onLeave() { pose.active = input.bodyMode; },
    readyDraw(g) {
      const msg = input.mode !== 'camera' ? '🖱 마우스 모드: 손 동작 미션만 나와요'
        : !pose.ready ? '⏳ 전신 인식 준비 중...' : pose.lm ? '✅ 전신이 보여요! 시작해요' : '⚠ 뒤로 물러나서 머리부터 발끝까지 보이게 서 주세요';
      text(g, msg, W / 2, 1000, 40, pose.lm ? '#8ce99a' : '#ffe066', 'center'); // 시작 버튼·설명 아래
      if (pose.lm) drawSkeleton(g);
    },
    init(sc) { resetMotion(); sc.poseOn = usePose(); sc.bag = []; sc.flash = 0; nextMission(sc); },
    step(sc, dt) {
      const m = sc.m;
      if (m.state === 'play') {
        m.prog = clamp(m.def.update(m, dt) ?? m.prog, 0, 1); m.t -= dt;
        if (m.prog >= 1) {
          m.state = 'ok'; m.rest = 1.2; sc.combo++; sc.best = Math.max(sc.best, sc.combo); sc.count++;
          const pts = 100 + Math.round(m.t * 10) + (sc.combo - 1) * 25; sc.score += pts;
          floatText(W / 2, 360, '성공! +' + pts, '#ffe066'); burst(W / 2, 500, '#ffd84a', 50, 800); sfx.win();
        } else if (m.t <= 0) { m.state = 'fail'; m.rest = 1.2; sc.combo = 0; sc.miss++; sfx.bad(); }
      } else { m.rest -= dt; if (m.rest <= 0) nextMission(sc); }
    },
    draw(g, sc, t) {
      const m = sc.m, d = m.def;
      if (sc.poseOn || usePose()) drawSkeleton(g);
      if (d.draw && m.state === 'play') d.draw(g, m, t);
      // 상단: 미션 이름, 시간·진행 바
      rr(g, 300, 30, W - 600, 130, 50); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill();
      text(g, d.icon + '  ' + d.title, W / 2, 90, 58, '#fff', 'center');
      rr(g, 340, 128, W - 680, 16, 8); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill();
      if (m.state === 'play') { rr(g, 340, 128, (W - 680) * clamp(m.t / m.max, 0, 1), 16, 8); g.fillStyle = m.t < 3 ? '#ff6b6b' : '#ffd43b'; g.fill(); }
      // 진행도(큰 링) + 힌트
      if (m.state === 'play') {
        const cx = W / 2, cy = 930; g.lineWidth = 22; g.lineCap = 'round';
        g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(cx, cy, 80, 0, 7); g.stroke();
        g.strokeStyle = '#51cf66'; g.beginPath(); g.arc(cx, cy, 80, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.prog); g.stroke();
        text(g, Math.round(m.prog * 100) + '%', cx, cy, 44, '#fff', 'center');
        if (d.hint) shadowText(g, d.hint(m), W / 2, 790, 72, '#fff');
      }
      if (m.state === 'ok') shadowText(g, '🎉 잘했어요!', W / 2, 520, 130, '#ffe066');
      if (m.state === 'fail') shadowText(g, '아쉬워요, 다음엔 할 수 있어요!', W / 2, 520, 80, '#cfe3ff');
      mascot(g, m.state === 'ok' ? 'happy' : m.state === 'fail' ? 'sad' : 'cheer', W - 190, H - 10, 280, t, m.state === 'fail' ? 0 : 12);
    },
  });
  // 전신 모드에서는 내 모습이 또렷이 보이도록 카메라 영상을 진하게
  Object.defineProperty(sc, 'videoAlpha', { get: () => (input.mode === 'camera' && pose.active ? 0.6 : undefined) });
  return sc;
}

// 큰 카드 2장짜리 선택 화면 (처음의 일반 / 층간소음 모드 선택에 씀)
// cards: [이동할 장면 id 또는 고를 때 할 일(함수), 이름, 설명, 예시, [색1, 색2], 그림]. back = null이면 뒤로 버튼 없음
export function createModeMenu(app, menuTitle, cards, back = null, subtitle = '어떤 모드로 할까요?') {
  const sc = { buttons: [] };
  sc.enter = () => {
    input.range = { lo: 0.2, hi: 0.8 };
    sc.buttons = back ? [new Button({ x: 40, y: 30, w: 260, h: 90, label: '← 뒤로', color: '#555c70', fontSize: 38, dwellTime: 0.8, onClick: () => app.go(back) })] : [];
    cards.forEach((c, i) => sc.buttons.push(new Button({
      x: 250 + i * 750, y: 290, w: 670, h: 640, label: c[1], dwellTime: 1.2, onClick: () => (typeof c[0] === 'function' ? c[0]() : app.go(c[0])),
      draw(g, b) {
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 36; g.shadowOffsetY = 16;
        const gr = g.createLinearGradient(0, b.y, 0, b.y + b.h); gr.addColorStop(0, c[4][0]); gr.addColorStop(1, c[4][1]);
        rr(g, b.x, b.y, b.w, b.h, 54); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
        rr(g, b.x + 10, b.y + 10, b.w - 20, b.h * 0.5, 44); g.fillStyle = 'rgba(255,255,255,.13)'; g.fill();
        sprite(g, c[5], b.x + b.w / 2, b.y + 215, 300);
        shadowText(g, c[1], b.x + b.w / 2, b.y + 440, 70, '#fff');
        text(g, c[2], b.x + b.w / 2, b.y + 520, 42, 'rgba(255,255,255,.92)', 'center', 800);
        text(g, c[3], b.x + b.w / 2, b.y + 580, 30, 'rgba(255,255,255,.8)', 'center', 700);
      },
    })));
  };
  sc.update = (dt) => updateButtons(sc.buttons, dt);
  sc.draw = (g) => { shadowText(g, menuTitle, W / 2, 150, 100, '#fff'); text(g, subtitle + ' · ' + pickHint(), W / 2, 235, 42, '#cfe3ff', 'center'); sc.buttons.forEach(b => drawButton(g, b)); };
  return sc;
}

// ───────────────────────── 4. 리듬터치 ─────────────────────────
const APPROACH = 1.3; // 동그라미가 모이는 시간(초)
const SCALE = [523, 587, 659, 784, 880];
export function createRhythmScene(app) {
  const spawn = (sc, hit, side) => {
    const pick = [380, 560, 740].filter(y => y !== sc.lastY[side]), y = pick[randInt(0, pick.length - 1)]; sc.lastY[side] = y;
    const x = side === 'L' ? rand(380, 700) : rand(1220, 1540);
    sc.notes.push({ hit, x, y, side, state: 'wait', done: 0 });
  };
  return gameShell(app, {
    backTo: 'move', hero: 'chr_rhythm', heroH: 380, title: '리듬터치', titleIcon: 'chr_rhythm', desc: '동그라미가 겹쳐지는 순간 손으로 터치해요', unit: '맞춘 박자', rules: [['터치', '동그라미가 모이면 손으로 터치'], ['색깔', '파랑은 왼쪽 · 빨강은 오른쪽']],
    descLines: ['왼쪽 파랑, 오른쪽 빨강 — 양손을 번갈아 써요', '가끔 양쪽에서 동시에! 두 손을 모두 써요', '점점 빨라져요 🎶'],
    duration: 50, range: { lo: 0.14, hi: 0.86 }, star1: 450, star2: 900, star3: 1300,
    init(sc) { Object.assign(sc, { clock: 0, bpm: 96, beatIdx: 0, nextHit: 2.4, notes: [], lastY: { L: 0, R: 0 }, pulse: 0, beatQ: [] }); },
    step(sc, dt) {
      sc.clock += dt; sc.pulse = Math.max(0, sc.pulse - dt * 3);
      // 노트 생성: 맞출 시각 APPROACH초 전에 등장
      while (sc.clock + APPROACH >= sc.nextHit && sc.nextHit < 50) {
        const k = sc.beatIdx, side = k % 2 === 0 ? 'L' : 'R';
        if (k % 8 === 7) { spawn(sc, sc.nextHit, 'L'); spawn(sc, sc.nextHit, 'R'); } else spawn(sc, sc.nextHit, side);
        const beat = 60 / sc.bpm;
        sc.beatQ.push({ t: sc.nextHit, k }, { t: sc.nextHit + beat / 2, hat: true });
        sc.beatIdx++; sc.bpm = Math.min(132, 96 + Math.floor(sc.beatIdx / 8) * 4); sc.nextHit += 60 / sc.bpm;
      }
      // 배경 음악(효과음 합성): 킥·하이햇·멜로디
      while (sc.beatQ.length && sc.beatQ[0].t <= sc.clock) {
        const b = sc.beatQ.shift();
        if (b.hat) sfx.hat(); else { sfx.kick(); sc.pulse = 1; if (b.k % 2 === 0) tone(SCALE[(b.k * 3 + randInt(0, 2)) % 5], 0, 0.22, 'triangle', 0.1); else tone(SCALE[(b.k + 2) % 5] / 2, 0, 0.18, 'sine', 0.12); }
      }
      // 판정
      const pts = input.hands;
      for (const n of sc.notes) {
        if (n.state !== 'wait') { n.done += dt; continue; }
        const e = sc.clock - n.hit;
        if (e > 0.3) { n.state = 'miss'; sc.combo = 0; sc.miss++; floatText(n.x, n.y - 90, 'MISS', '#ff8a8a'); }
        else if (Math.abs(e) <= 0.22 && pts.some(h => !h.fist && Math.hypot(h.x - n.x, h.y - n.y) < 120)) {
          const perfect = Math.abs(e) <= 0.11, mult = Math.min(4, 1 + Math.floor(sc.combo / 6));
          n.state = 'hit'; sc.combo++; sc.best = Math.max(sc.best, sc.combo); sc.count++; sc.score += (perfect ? 30 : 15) * mult;
          fx(n.side === 'L' ? 'obj_shatter_circle' : 'obj_shatter_square', n.x, n.y, 300, n.side === 'L' ? 0 : 230, 0.5);
          floatText(n.x, n.y - 90, perfect ? 'PERFECT!' : 'GOOD', perfect ? '#ffe066' : '#cfe3ff'); sfx.pop();
        }
      }
      sc.notes = sc.notes.filter(n => n.done < 0.5);
    },
    draw(g, sc, t) {
      if (sc.pulse > 0) { g.fillStyle = `rgba(255,255,255,${sc.pulse * 0.12})`; g.fillRect(0, 0, W, H); }
      // 춤추는 병아리 (박자에 맞춰 통통)
      sprite(g, 'mascot_cheer', W / 2, H - 190 - sc.pulse * 36, 330 * (1 + sc.pulse * 0.05));
      for (const n of sc.notes) {
        if (n.state !== 'wait') continue;
        const e = n.hit - sc.clock, k = clamp(e / APPROACH, 0, 1), ring = 78 + k * 250, a = Math.min(1, (APPROACH - e) * 3 + 0.2);
        g.save(); g.globalAlpha = a;
        g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
        if (n.side === 'L') sprite(g, 'obj_circle', n.x, n.y, 150); else sprite(g, 'obj_square', n.x, n.y, 150, { hue: 230 });
        g.shadowColor = 'transparent';
        g.lineWidth = 10; g.strokeStyle = n.side === 'L' ? '#9ad4ff' : '#ff9a9a'; g.beginPath(); g.arc(n.x, n.y, ring, 0, 7); g.stroke();
        g.restore();
      }
      if (sc.combo >= 3) shadowText(g, `${sc.combo} 콤보`, W / 2, 240, 70, '#ffa94d');
    },
  });
}
