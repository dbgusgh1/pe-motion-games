// MOSESS_FOR 2인용: 과일 닌자 · 두더지 · 몬스터전 (대결 / 협동)
// 그림·소리·인식 모델은 ../MOSESS_FOR 것을 그대로 불러 씀 (원래 게임은 고치지 않음)
import { W, H, ctx, stage, fitStage, drawWide, img, imgProgress, sprite, text, textW, shadowText, rr, star, sfx, burst, floatText, updateParticles, drawParticles, unlockAudio, rand, randInt, clamp, tinted } from '../MOSESS_FOR/core.js';
import { Music } from '../MOSESS_FOR/music.js';

// ───────── 숫자 조절 ─────────
const LEVELS = [ // 사람마다 따로 고름. 점수는 모두 같음
  { name: '쉬움', sub: '아이에게 추천', col: '#22c55e', fall: 0.72, reach: 62, up: 2.3, spider: 0.10, swing: 3.4, dmg: 1.4, warn: 2.6 },
  { name: '보통', sub: '처음이면 이걸로', col: '#3b82f6', fall: 0.88, reach: 34, up: 1.6, spider: 0.20, swing: 4.6, dmg: 1.0, warn: 1.9 },
  { name: '어려움', sub: '잘하는 사람', col: '#ef4444', fall: 1.05, reach: 12, up: 1.05, spider: 0.28, swing: 5.6, dmg: 0.85, warn: 1.4 },
];
const TIME = { ninja: 60, mole: 60, boss: 90 };
const COL = ['#ff7a2f', '#2f9bff'], NAME = ['왼쪽 선수', '오른쪽 선수'];
const Q = new URLSearchParams(location.search), DEMO0 = Q.has('demo');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ } } };
const speak = s => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(s); u.lang = 'ko-KR'; u.rate = 1.25; if (!Music.muted) speechSynthesis.speak(u); } catch (e) { /* 무시 */ } };

// ───────── 두 사람 인식 ─────────
// 몸 좌표 u: 어깨 가운데가 (0,0), 어깨너비가 1. 키·팔 길이·거리가 달라도 같은 범위로 움직임
const J = { nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24 };
const REST = { nose: [0, -0.75], ls: [0.5, 0], rs: [-0.5, 0], le: [0.7, 0.8], re: [-0.7, 0.8], lw: [0.75, 1.55], rw: [-0.75, 1.55], lh: [0.32, 1.45], rh: [-0.32, 1.45] };
const mk = i => ({ i, level: 1, seen: -9, x: null, unit: 0, tgt: structuredClone(REST), u: structuredClone(REST), hands: [0, 1].map(k => ({ k, x: 0, y: 0, px: 0, py: 0, sp: 0, trail: [], cd: 0 })), guardT: -9, up: false, stun: 0 });
const P = [mk(0), mk(1)];
const CAM = { v: document.getElementById('v'), on: false, demo: DEMO0, status: '', err: '', lastT: -1, lastDet: -1e9, ms: 30, fps: 0, n: 0, t0: 0 };
let landmarker = null;
const IR = /\b(ir|infrared|depth)\b|적외선|virtual|obs|snap camera/i;
async function openCam() {
  const base = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, open = async v => { const s = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); if (CAM.v.srcObject) CAM.v.srcObject.getTracks().forEach(t => t.stop()); CAM.v.srcObject = s; await CAM.v.play(); return s.getVideoTracks()[0].label; };
  let label; try { label = await open({ ...base, facingMode: 'user' }); } catch (e) { if (e.name === 'NotAllowedError') throw e; label = await open(true); }
  if (IR.test(label)) for (const d of (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.label && !IR.test(d.label))) { try { await open({ ...base, deviceId: { exact: d.deviceId } }); break; } catch (e) { /* 다음 카메라 */ } }
}
async function startCam() {
  CAM.err = ''; CAM.status = '카메라를 켜는 중...';
  try {
    await openCam(); CAM.status = '두 사람 인식을 준비하는 중...';
    if (!landmarker) {
      const { PoseLandmarker, FilesetResolver } = await import('../MOSESS_FOR/lib/vision_bundle.mjs');
      const fs = await FilesetResolver.forVisionTasks(new URL('../MOSESS_FOR/lib/wasm', import.meta.url).href);
      const make = delegate => PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: new URL('../MOSESS_FOR/models/pose_landmarker_lite.task', import.meta.url).href, delegate }, runningMode: 'VIDEO', numPoses: 2, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      try { landmarker = await make('GPU'); } catch (e) { console.warn('GPU 실패, CPU로', e); landmarker = await make('CPU'); }
    }
    CAM.on = true; CAM.demo = false; CAM.status = ''; go('setup');
  } catch (e) {
    console.error(e); CAM.status = '';
    CAM.err = e.name === 'NotAllowedError' ? '카메라가 막혀 있어요. 주소창 옆 설정에서 카메라를 허용하고 새로고침해 주세요' : e.name === 'NotReadableError' ? '다른 프로그램이 카메라를 쓰고 있어요. 그 프로그램을 끄고 다시 눌러 주세요' : e.name === 'NotFoundError' ? '카메라를 찾지 못했어요. 웹캠 연결을 확인해 주세요' : '준비하지 못했어요: ' + e.message;
  }
}
// 사람 → 선수 배정: 두 명이면 화면 왼쪽 사람이 왼쪽 선수. 한 명이면 마지막 자리와 가까운 쪽
function assign(list, now) {
  const ps = list.map(lm => ({ lm, x: 1 - (lm[11].x + lm[12].x) / 2, w: Math.abs(lm[11].x - lm[12].x) })).sort((a, b) => a.x - b.x);
  if (ps.length === 2 && ps[1].x - ps[0].x < Math.max(0.05, Math.max(ps[0].w, ps[1].w) * 0.6)) ps.pop(); // 한 사람이 두 번 잡힌 경우
  if (ps.length === 2) { feed(P[0], ps[0], now); feed(P[1], ps[1], now); }
  else if (ps.length === 1) { const p = ps[0], d = P.map((q, i) => Math.abs(p.x - (now - q.seen < 3 && q.x !== null ? q.x : i ? 0.75 : 0.25))); feed(P[d[0] <= d[1] ? 0 : 1], p, now); }
}
function feed(pl, p, now) {
  const lm = p.lm, A = (CAM.v.videoWidth || 16) / (CAM.v.videoHeight || 9), X = k => (1 - lm[k].x) * A, Y = k => lm[k].y;
  const cx = (X(11) + X(12)) / 2, cy = (Y(11) + Y(12)) / 2, sw = Math.hypot(X(11) - X(12), Y(11) - Y(12)), torso = Math.hypot((X(23) + X(24)) / 2 - cx, (Y(23) + Y(24)) / 2 - cy);
  const unit = Math.max(sw, torso * 0.62, 0.02); // 옆으로 서서 어깨가 좁아 보여도 몸통 길이로 보정
  if (now - pl.seen > 1.5 || !pl.unit) pl.unit = unit; else pl.unit += (unit - pl.unit) * 0.08;
  const dt = clamp(now - pl.seen, 0.012, 0.2);
  for (const [n, k] of Object.entries(J)) {
    if ((lm[k].visibility ?? 1) < 0.35 && (n === 'lw' || n === 'rw')) continue; // 안 보이는 손은 마지막 자리 유지
    const v = [(X(k) - cx) / pl.unit, (Y(k) - cy) / pl.unit], o = pl.tgt[n], sp = Math.hypot(v[0] - o[0], v[1] - o[1]) / dt, a = clamp(0.35 + sp * 0.12, 0.35, 1);
    pl.tgt[n] = [o[0] + (v[0] - o[0]) * a, o[1] + (v[1] - o[1]) * a];
  }
  pl.seen = now; pl.x = p.x;
}
function detect(ms) {
  const now = ms / 1000; if (!CAM.on || CAM.demo || !landmarker) return; const v = CAM.v;
  if (v.readyState < 2 || v.currentTime === CAM.lastT || ms - CAM.lastDet < Math.min(70, CAM.ms * 1.3)) return;
  CAM.lastT = v.currentTime; CAM.lastDet = ms; const t0 = performance.now(); let r; try { r = landmarker.detectForVideo(v, ms); } catch (e) { console.warn(e); return; }
  CAM.ms += (performance.now() - t0 - CAM.ms) * 0.1; CAM.n++; if (ms - CAM.t0 > 1000) { CAM.fps = Math.round(CAM.n * 1000 / (ms - CAM.t0)); CAM.n = 0; CAM.t0 = ms; }
  assign(r.landmarks || [], now);
}
const here = i => CAM.demo || T - P[i].seen < 0.7;
let T = 0;

// 몸 좌표 → 화면. 게임에서는 각자 자기 쪽 절반, 메뉴에서는 더 넓게 닿음
const Z = [{ cx: 480 }, { cx: 1440 }], SY = 590;
let gain = 190;
const px = (i, u) => [Z[i].cx + u[0] * gain, SY + u[1] * gain], toU = (i, x, y) => [(x - Z[i].cx) / gain, (y - SY) / gain];
function updateBodies(dt) {
  for (const pl of P) {
    if (CAM.demo) demoBody(pl, dt);
    const k = Math.min(1, dt * 28);
    for (const n in pl.u) { pl.u[n][0] += (pl.tgt[n][0] - pl.u[n][0]) * k; pl.u[n][1] += (pl.tgt[n][1] - pl.u[n][1]) * k; }
    pl.stun = Math.max(0, pl.stun - dt);
    pl.hands.forEach((h, j) => {
      const u = pl.u[j ? 'rw' : 'lw'], [x, y] = px(pl.i, u); h.px = h.fresh ? h.x : x; h.py = h.fresh ? h.y : y; h.x = x; h.y = y; h.fresh = true;
      const sp = Math.hypot(h.x - h.px, h.y - h.py) / gain / Math.max(dt, 0.008); h.sp += (sp - h.sp) * Math.min(1, dt * 22); h.cd = Math.max(0, h.cd - dt);
      h.trail.push([x, y, T]); while (h.trail.length && T - h.trail[0][2] > 0.22) h.trail.shift();
    });
    const a = pl.u.lw, b = pl.u.rw, close = Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.15, chest = a[1] > -0.9 && a[1] < 1.25 && b[1] > -0.9 && b[1] < 1.25;
    if (close && chest) pl.guardT = T; pl.up = a[1] < pl.u.nose[1] && b[1] < pl.u.nose[1];
  }
}
const guarding = pl => T - pl.guardT < 0.25;
// 시범 선수(카메라 없이 구경·점검용)
function demoBody(pl, dt) {
  const want = (S === 'play' && G && !G.pause && G.bot && G.bot(pl.i)) || {}; const l = want.l || REST.lw, r = want.r || REST.rw, sp = want.v || 9;
  for (const [n, t] of [['lw', l], ['rw', r]]) { const c = pl.tgt[n], d = Math.hypot(t[0] - c[0], t[1] - c[1]), m = Math.min(d, sp * dt); if (d > 0.001) { c[0] += (t[0] - c[0]) / d * m; c[1] += (t[1] - c[1]) / d * m; } }
  for (const [e, s, w] of [['le', 'ls', 'lw'], ['re', 'rs', 'rw']]) pl.tgt[e] = [(pl.tgt[s][0] + pl.tgt[w][0]) / 2 + (e === 'le' ? 0.15 : -0.15), (pl.tgt[s][1] + pl.tgt[w][1]) / 2 + 0.1];
  pl.seen = T;
}

// ───────── 그리기 도우미 ─────────
const BONES = [['ls', 'rs'], ['ls', 'le'], ['le', 'lw'], ['rs', 're'], ['re', 'rw'], ['ls', 'lh'], ['rs', 'rh'], ['lh', 'rh']];
function drawBody(g, pl, a = 0.75) {
  if (!here(pl.i)) return; g.save(); g.globalAlpha = a * (pl.stun > 0 ? 0.45 : 1); g.lineCap = 'round'; const q = n => px(pl.i, pl.u[n]);
  for (const [w, c] of [[26, 'rgba(0,0,0,.45)'], [16, COL[pl.i]]]) { g.lineWidth = w; g.strokeStyle = c; for (const [m, n] of BONES) { const s = q(m), e = q(n); g.beginPath(); g.moveTo(...s); g.lineTo(...e); g.stroke(); } }
  g.beginPath(); ['ls', 'rs', 'rh', 'lh'].forEach((m, k) => g[k ? 'lineTo' : 'moveTo'](...q(m))); g.closePath(); g.fillStyle = COL[pl.i]; g.fill();
  const n = q('nose'); g.beginPath(); g.arc(n[0], n[1] - 4, gain * 0.42, 0, 7); g.fillStyle = COL[pl.i]; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.restore();
}
function drawHands(g, pl, r = 34) {
  if (!here(pl.i)) return;
  for (const h of pl.hands) {
    g.save(); g.lineCap = 'round'; for (let i = 1; i < h.trail.length; i++) { g.globalAlpha = i / h.trail.length * 0.8; g.lineWidth = r * 1.3 * i / h.trail.length; g.strokeStyle = COL[pl.i]; g.beginPath(); g.moveTo(h.trail[i - 1][0], h.trail[i - 1][1]); g.lineTo(h.trail[i][0], h.trail[i][1]); g.stroke(); }
    g.globalAlpha = pl.stun > 0 ? 0.4 : 1; g.beginPath(); g.arc(h.x, h.y, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 10; g.strokeStyle = COL[pl.i]; g.stroke(); g.restore();
  }
}
function bg(g, name, dim) { const im = img(name); g.fillStyle = '#16215e'; g.fillRect(0, 0, W, H); if (im) { const s = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s; drawWide(g, im, (W - w) / 2, (H - h) / 2, w, h); } g.fillStyle = `rgba(10,15,50,${dim})`; g.fillRect(0, 0, W, H); }
function preview(g, x, y, w) { // 내 모습 작은 창(거울)
  if (!CAM.on || CAM.v.readyState < 2) return; const h = w * 9 / 16; g.save(); rr(g, x, y, w, h, 24); g.clip(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(CAM.v, 0, 0, w, h); g.restore(); rr(g, x, y, w, h, 24); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#ffffffcc'; g.fillRect(x + w / 2 - 2, y + 6, 4, h - 12);
}
function panel(g, x, y, w, h, c = 'rgba(8,12,40,.72)', r = 34) { rr(g, x, y, w, h, r); g.fillStyle = c; g.fill(); }
function hearts(g, n, max, x, y) { for (let i = 0; i < max; i++) text(g, '♥', x + i * 62, y, 64, i < n ? '#ff5b6e' : 'rgba(255,255,255,.25)', 'center', 900); }

// ───────── 버튼: 클릭·터치 또는 손을 1.2초 올려 두기 ─────────
let btns = [];
const click = { p: null };
function toStage(e) { const r = ctx.canvas.getBoundingClientRect(), k = Math.min(r.width / (W + stage.mx * 2), r.height / (H + stage.my * 2)); return { x: (e.clientX - r.left - r.width / 2) / k + W / 2, y: (e.clientY - r.top - r.height / 2) / k + H / 2 }; }
document.addEventListener('pointerdown', e => { unlockAudio(); click.p = toStage(e); });
const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
function stepBtns(dt) {
  const c = click.p; click.p = null;
  for (const b of btns) {
    if (c && inside(b, c.x, c.y)) { sfx.click(); b.on(); return; }
    if (b.clickOnly || CAM.demo) continue;
    const hov = P.some(pl => (b.who === undefined || b.who === pl.i) && here(pl.i) && pl.hands.some(h => inside(b, h.x, h.y)));
    b.t = hov ? (b.t || 0) + dt : Math.max(0, (b.t || 0) - dt * 2); if (b.t >= 1.2 && T - S_t > 0.8) { b.t = 0; sfx.click(); b.on(); return; }
  }
}
function drawBtns(g) {
  for (const b of btns) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 20; g.shadowOffsetY = 8; rr(g, b.x, b.y, b.w, b.h, 30); g.fillStyle = b.col || '#3a7bff'; g.fill(); g.restore();
    if (b.t > 0) { g.save(); rr(g, b.x, b.y, b.w, b.h, 30); g.clip(); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(b.x, b.y, b.w * clamp(b.t / 1.2, 0, 1), b.h); g.restore(); }
    rr(g, b.x, b.y, b.w, b.h, 30); g.lineWidth = b.sel ? 12 : 5; g.strokeStyle = b.sel ? '#ffe066' : 'rgba(255,255,255,.7)'; g.stroke();
    if (b.icon) sprite(g, b.icon, b.x + 85, b.y + b.h / 2, b.h * 0.82); const cx = b.x + b.w / 2 + (b.icon ? 60 : 0);
    shadowText(g, b.label, cx, b.y + b.h / 2 - (b.sub ? 18 : 0), b.fs || 54, '#fff'); if (b.sub) text(g, b.sub, cx, b.y + b.h / 2 + 38, 30, 'rgba(255,255,255,.92)', 'center', 700);
  }
}

// ───────── 화면 흐름: start → setup(난이도) → select(게임) → count → play → result ─────────
let S = 'start', S_t = 0, G = null, last = ['ninja', 'vs'];
const INFO = { ninja: ['과일 닌자', 'chr_ninja'], mole: ['두더지 잡기', 'chr_mole'], boss: ['몬스터전', 'chr_warrior'] };
function go(s) {
  S = s; S_t = T; btns = []; gain = s === 'play' || s === 'count' ? (G.mode === 'co' ? 215 : 190) : 330; P.forEach(p => p.hands.forEach(h => { h.fresh = false; h.trail.length = 0; }));
  if (s === 'start') { btns = [{ x: 610, y: 700, w: 700, h: 150, label: '시작하기', fs: 72, col: '#ff7a2f', on: () => { if (!CAM.status) startCam(); } }, { x: 710, y: 880, w: 500, h: 90, label: '카메라 없이 구경하기', fs: 38, col: '#555c70', on: () => { CAM.demo = true; go('setup'); } }, { x: 40, y: 30, w: 330, h: 80, label: '← 1인용으로', fs: 34, col: '#555c70', clickOnly: 1, on: () => { location.href = '../MOSESS_FOR/'; } }]; }
  if (s === 'setup') { P.forEach(p => { p.ok = false; }); LEVELS.forEach((L, k) => [0, 1].forEach(i => btns.push({ who: i, lv: k, x: (i ? 1190 : 210), y: 330 + k * 170, w: 520, h: 145, label: L.name, sub: L.sub, col: L.col, on: () => { P[i].level = k; P[i].ok = true; sfx.good(); } }))); }
  if (s === 'select') {
    Object.entries(INFO).forEach(([id, [label, icon]], r) => [['vs', '대결', '#e8590c'], ['co', '협동', '#2f9e44']].forEach(([m, ml, col], c) => btns.push({ x: 330 + c * 650, y: 270 + r * 215, w: 610, h: 185, icon, label: label + ' ' + ml, fs: 50, sub: { ninjavs: '60초 동안 더 많이 베기', ninjaco: '함께 3단계 깨기', molevs: '60초 동안 더 많이 잡기', moleco: '함께 3단계 깨기', bossvs: '먼저 5마리 쓰러뜨리기', bossco: '드래곤 3마리 물리치기' }[id + m], col, on: () => begin(id, m) })));
    btns.push({ x: 40, y: 30, w: 330, h: 90, label: '난이도 바꾸기', fs: 38, col: '#555c70', on: () => go('setup') });
  }
  if (s === 'result') btns = [{ x: 430, y: 830, w: 500, h: 140, label: '한 번 더!', col: '#ff7a2f', on: () => begin(...last) }, { x: 990, y: 830, w: 500, h: 140, label: '다른 게임', col: '#3a7bff', on: () => go('select') }];
  if (s === 'play' || s === 'count') btns = [{ x: 24, y: 24, w: 170, h: 66, label: '그만하기', fs: 30, col: 'rgba(60,64,90,.8)', clickOnly: 1, on: () => go('select') }];
  Music.play(s === 'play' || s === 'count' ? TRK[G.id] : TRK.menu);
}
const TRK = { menu: 'menu#synth', ninja: 'ninja#synth', mole: 'mission#synth', boss: 'boss#synth' };
function begin(id, mode) { last = [id, mode]; G = GAMES[id](mode); G.id = id; G.mode = mode; G.pause = ''; G.missT = 0; P.forEach(p => { p.stun = 0; p.guardT = -9; }); go('count'); speak('준비!'); }
function finish(r) { G.res = r; if (r.win === -2) sfx.bad(); else sfx.win(); burst(W / 2, 400, '#ffd84a', 60, 900); const k = 'mf2p|' + G.id + G.mode; if (r.score !== undefined) { r.best = store.get(k, 0); if (r.score > r.best) store.set(k, r.score); } go('result'); speak(r.title); }
const vsResult = (a, b, unit) => ({ win: a === b ? -1 : a > b ? 0 : 1, title: a === b ? '비겼어요!' : NAME[a > b ? 0 : 1] + ' 승리!', a, b, unit });

// ───────── 과일 닌자 ─────────
const FR = ['strawberry', 'grape', 'watermelon', 'pineapple', 'blueberry', 'pomegranate'], JUICE = { strawberry: '#ff4d5e', grape: '#9b5de5', watermelon: '#ff5470', pineapple: '#ffd43b', blueberry: '#4c6ef5', pomegranate: '#e03131' }, GY = 1150;
const seg = (x1, y1, x2, y2, x, y) => { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy, k = l ? clamp(((x - x1) * dx + (y - y1) * dy) / l, 0, 1) : 0; return Math.hypot(x - x1 - dx * k, y - y1 - dy * k); };
function ninja(mode) {
  const co = mode === 'co', o = { f: [], pc: [], score: [0, 0], n: [0, 0], combo: [0, 0], left: TIME.ninja, sp: 0.4, stg: 0, got: 0, hp: 5, miss: 0, wave: 0, banner: 0 };
  const need = [18, 28, 38];
  const add = (side, kind, dx, apex) => { const L = LEVELS[P[side].level], s = L.fall, g = GY * s * s, x = Z[side].cx + dx; o.f.push({ side, kind, mon: ['slime', 'bat', 'ghost', 'goblin'][randInt(0, 3)], x, y: H + 90, g, vx: -dx * 0.35 * s, vy: -Math.sqrt(2 * g * (H + 90 - apex)), rot: rand(0, 6), vr: rand(-3, 3), r: 78 }); };
  const big = () => { const s = Math.min(...P.map(p => LEVELS[p.level].fall)) * 0.8, g = GY * s * s; o.f.push({ big: true, cut: [-9, -9], kind: 'watermelon', x: W / 2, y: H + 150, g, vx: 0, vy: -Math.sqrt(2 * g * (H + 150 - 330)), rot: 0, vr: 1, r: 170 }); };
  const heart = m => { if (T < (o.safeT || 0)) return; o.safeT = T + 2; o.hp--; sfx.bad(); floatText(W / 2, 330, m, '#ff8a8a'); o.flash = 0.4; };
  function cut(f, i, h) {
    f.dead = true; const pl = P[i];
    if (f.kind === 'mon') { sfx.bad(); burst(f.x, f.y, '#9b6bd6', 20, 500); o.combo[i] = 0; pl.stun = 1; if (co) heart('몬스터는 베면 안 돼요!'); else { o.score[i] = Math.max(0, o.score[i] - 20); floatText(f.x, f.y - 60, '-20', '#ff8a8a'); } return; }
    o.combo[i]++; o.n[i]++; o.got++; const pt = 10 + Math.min(4, Math.floor(o.combo[i] / 5)) * 5; o.score[i] += pt; floatText(f.x, f.y - 60, '+' + pt, '#fff'); pop(f, h);
  }
  function pop(f, h) { sfx.slice(); sfx.hit(); burst(f.x, f.y, JUICE[f.kind], 24, 620); const a = Math.atan2(h.y - h.py, h.x - h.px), nx = -Math.sin(a), ny = Math.cos(a); [-1, 1].forEach((s, k) => o.pc.push({ name: 'fruit_' + f.kind + (k ? '_cut' : '_piece'), x: f.x, y: f.y, vx: f.vx + nx * s * 260, vy: f.vy * 0.4 + ny * s * 260 - 100, rot: f.rot, vr: s * 5, h: f.r * 1.7, life: 1.2 })); }
  o.step = dt => {
    o.flash = Math.max(0, (o.flash || 0) - dt); o.banner = Math.max(0, o.banner - dt);
    if (!co) o.left -= dt; o.sp -= dt;
    if (o.sp <= 0 && !(co && o.banner > 0) && (co || o.left > 1.5)) { // 양쪽에 같은 과일이 같은 수만큼 나와서 공평함
      o.wave++; const fast = co ? o.stg * 0.12 : (1 - o.left / TIME.ninja) * 0.35; o.sp = 1.25 - fast; const n = 1 + (Math.random() < 0.45 + fast ? 1 : 0), bad = o.wave > 3 && Math.random() < (co ? 0.13 : 0.2);
      for (let k = 0; k < n; k++) { const kd = FR[randInt(0, 5)], dx = rand(-300, 300), ap = rand(250, 480); add(0, kd, -dx, ap); add(1, kd, dx, ap); }
      if (bad) { const dx = rand(-280, 280); add(0, 'mon', -dx, 330); add(1, 'mon', dx, 330); }
      if (co && o.wave % 6 === 0) big();
    }
    for (const f of o.f) { f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; if (f.y > H + 170 && f.vy > 0) { f.dead = true; if (co && f.kind !== 'mon' && !f.big) { o.miss++; if (o.miss >= 20) { o.miss = 0; heart('과일을 많이 놓쳤어요!'); } } if (!f.big && f.kind !== 'mon') o.combo[f.side] = 0; } }
    for (const pl of P) if (pl.stun <= 0) for (const h of pl.hands) {
      if (h.sp < 2.6) continue; const L = LEVELS[pl.level];
      for (const f of o.f) {
        if (f.dead || (!co && f.side !== pl.i)) continue; const d = seg(h.px, h.py, h.x, h.y, f.x, f.y);
        if (f.big) { if (d < f.r + 40 && T - f.cut[pl.i] > 0.5) { f.cut[pl.i] = T; sfx.hit(); burst(h.x, h.y, COL[pl.i], 14, 400); if (T - f.cut[1 - pl.i] < 1.5) { f.dead = true; o.got += 5; P.forEach(p => { o.score[p.i] += 50; }); pop(f, h); sfx.win(); floatText(W / 2, 360, '합체 베기! +100', '#ffe066'); } } continue; }
        if (d < (f.kind === 'mon' ? 46 : f.r + L.reach) && (f.kind !== 'mon' || h.sp > 5.5)) cut(f, pl.i, h);
      }
    }
    o.f = o.f.filter(f => !f.dead); for (const p of o.pc) { p.vy += GY * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; } o.pc = o.pc.filter(p => p.life > 0);
    if (!co && o.left <= 0) finish(vsResult(o.score[0], o.score[1], '점'));
    if (co) { if (o.hp <= 0) finish({ win: -2, title: o.stg + 1 + '단계까지 갔어요!', stars: o.stg, score: o.score[0] + o.score[1], sub: '하트가 모두 없어졌어요. 다시 해 볼까요?' }); else if (o.got >= need[o.stg]) { if (o.stg === 2) finish({ win: 2, title: '둘이 함께 성공!', stars: o.hp >= 4 ? 3 : o.hp >= 2 ? 2 : 1, score: o.score[0] + o.score[1], sub: '남은 하트 ' + o.hp + '개' }); else { o.stg++; o.got = 0; o.f = []; o.banner = 2.2; o.hp = Math.min(5, o.hp + 1); sfx.win(); } } }
  };
  o.draw = g => {
    bg(g, co ? ['bg_sky', 'bg_village', 'bg_space'][o.stg] : 'bg_sky', 0.28); P.forEach(p => drawBody(g, p, 0.5));
    for (const f of o.f) { if (f.big) { g.save(); g.beginPath(); g.arc(f.x, f.y, f.r + 24, 0, 7); g.lineWidth = 14; g.strokeStyle = '#ffe066'; g.setLineDash([30, 18]); g.stroke(); g.restore(); sprite(g, 'fruit_watermelon', f.x, f.y, f.r * 2, { rot: f.rot * 0.2 }); [0, 1].forEach(i => { if (T - f.cut[i] < 1.5) { g.beginPath(); g.arc(f.x + (i ? 60 : -60), f.y, 34, 0, 7); g.fillStyle = COL[i]; g.fill(); } }); shadowText(g, '둘이 같이!', f.x, f.y - f.r - 60, 56, '#ffe066'); } else if (f.kind === 'mon') { sprite(g, 'mon_' + f.mon + '_idle', f.x, f.y, 180); g.beginPath(); g.arc(f.x, f.y, 100, 0, 7); g.lineWidth = 8; g.strokeStyle = '#ff3b3b'; g.setLineDash([16, 12]); g.stroke(); g.setLineDash([]); } else sprite(g, 'fruit_' + f.kind, f.x, f.y, 175, { rot: f.rot }); }
    for (const p of o.pc) { g.save(); g.globalAlpha = Math.min(1, p.life / 0.4); sprite(g, p.name, p.x, p.y, p.h, { rot: p.rot }); g.restore(); }
    P.forEach(p => drawHands(g, p)); if (co) coHud(g, o, need, '벤 과일', 20); else vsHud(g, o.score, o.left);
  };
  o.bot = i => { const f = o.f.filter(f => (f.big || (f.side === i && f.kind !== 'mon')) && f.y < 960).sort((a, b) => b.y - a.y)[i && !co && T % 3 < 1 ? 9 : 0]; if (!f) return {}; const w = Math.sin(T * 26) * 130, k = f.x > Z[i].cx ? 'l' : 'r', q = toU(i, f.x + w, f.y); return { [k]: q, v: 13 }; };
  return o;
}

// ───────── 두더지 ─────────
const FRIEND = Array.from({ length: 6 }, (_, i) => 'obj_decoy_' + (i + 1));
function mole(mode) {
  const co = mode === 'co', o = { score: [0, 0], n: [0, 0], left: TIME.mole, sp: 0.6, hp: 5, stg: 0, got: 0, miss: 0, wave: 0, banner: 0, holes: [[], []] }, need = [18, 26, 34];
  [0, 1].forEach(s => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.holes[s].push({ side: s, x: Z[s].cx + (c - 1) * 270 * (s ? 1 : -1), y: 470 + r * 215, m: null }); }); // 양쪽이 거울처럼 같은 배치
  const heart = m => { if (T < (o.safeT || 0)) return; o.safeT = T + 2; o.hp--; sfx.bad(); floatText(W / 2, 330, m, '#ff8a8a'); o.flash = 0.4; };
  const put = (s, k, kind, tw) => { const h = o.holes[s][k]; if (!h.m) h.m = { t: 0, dur: LEVELS[P[s].level].up * (kind === 'gold' ? 0.8 : 1) * (tw ? 1.5 : 1) * (co ? 1 - o.stg * 0.1 : 1), kind, face: FRIEND[randInt(0, 5)], hit: false, tw }; };
  o.step = dt => {
    o.flash = Math.max(0, (o.flash || 0) - dt); o.banner = Math.max(0, o.banner - dt); if (!co) o.left -= dt; o.sp -= dt;
    if (o.sp <= 0 && !(co && o.banner > 0) && (co || o.left > 1)) {
      o.wave++; o.sp = co ? 1.05 - o.stg * 0.12 : 0.75 + 0.35 * o.left / TIME.mole; const free = o.holes[0].map((h, k) => k).filter(k => !o.holes[0][k].m && !o.holes[1][k].m);
      if (free.length) { const k = free[randInt(0, free.length - 1)], r = Math.random();
        if (co && o.wave % 6 === 0) { const tw = { hit: [-9, -9], done: false }; put(0, k, 'twin', tw); put(1, k, 'twin', tw); }
        else { const kind = Math.random() < 0.08 ? 'gold' : 'f'; [0, 1].forEach(s => put(s, k, r < LEVELS[P[s].level].spider ? 'spider' : kind)); } }
    }
    for (const h of o.holes.flat()) {
      const m = h.m; if (!m) continue; m.t += dt; m.up = m.hit ? Math.max(0, (m.up || 0) - dt * 7) : clamp(Math.min(m.t / 0.2, (m.dur - m.t) / 0.2), 0, 1);
      if (!m.hit && m.up > 0.5) for (const pl of P) { if (pl.stun > 0 || pl.i !== h.side || m.hit) continue; const L = LEVELS[pl.level];
        if (!pl.hands.some(q => seg(q.px, q.py, q.x, q.y, h.x, h.y - 75) < (m.kind === 'spider' ? 72 : 88 + L.reach))) continue;
        m.hit = true; m.t = Math.max(m.t, m.dur - 0.3);
        if (m.kind === 'spider') { pl.stun = 0.9; burst(h.x, h.y - 80, '#9b6bd6', 18, 450); if (co) heart('거미는 만지면 안 돼요!'); else { sfx.bad(); o.score[pl.i] = Math.max(0, o.score[pl.i] - 10); floatText(h.x, h.y - 170, '-10', '#ff8a8a'); } }
        else { const pt = m.kind === 'gold' ? 30 : 10; o.score[pl.i] += pt; o.n[pl.i]++; o.got++; sfx.pop(); burst(h.x, h.y - 80, m.kind === 'gold' ? '#ffd43b' : COL[pl.i], 18, 500); floatText(h.x, h.y - 170, '+' + pt, '#fff');
          if (m.tw) { m.tw.hit[pl.i] = T; if (!m.tw.done && T - m.tw.hit[1 - pl.i] < 1.2) { m.tw.done = true; o.got += 3; P.forEach(p => { o.score[p.i] += 25; }); sfx.win(); floatText(W / 2, 360, '쌍둥이 동시에! +50', '#ffe066'); } } } }
      if (m.t >= m.dur) { if (co && !m.hit && m.kind !== 'spider') { o.miss++; if (o.miss >= 10) { o.miss = 0; heart('두더지를 많이 놓쳤어요!'); } } h.m = null; }
    }
    if (!co && o.left <= 0) finish(vsResult(o.score[0], o.score[1], '점'));
    if (co) { if (o.hp <= 0) finish({ win: -2, title: o.stg + 1 + '단계까지 갔어요!', stars: o.stg, score: o.score[0] + o.score[1], sub: '하트가 모두 없어졌어요. 다시 해 볼까요?' }); else if (o.got >= need[o.stg]) { if (o.stg === 2) finish({ win: 2, title: '둘이 함께 성공!', stars: o.hp >= 4 ? 3 : o.hp >= 2 ? 2 : 1, score: o.score[0] + o.score[1], sub: '남은 하트 ' + o.hp + '개' }); else { o.stg++; o.got = 0; o.banner = 2.2; o.hp = Math.min(5, o.hp + 1); o.holes.flat().forEach(h => { h.m = null; }); sfx.win(); } } }
  };
  o.draw = g => {
    bg(g, 'bg_mole', 0.14); const s = 185; P.forEach(p => drawBody(g, p, 0.3));
    for (const h of o.holes.flat()) { const m = h.m;
      g.fillStyle = 'rgba(30,18,10,.85)'; g.beginPath(); g.ellipse(h.x, h.y, s * 0.55, s * 0.18, 0, 0, 7); g.fill();
      if (m && m.up > 0) { g.save(); g.beginPath(); g.rect(h.x - s, h.y - s * 1.7, s * 2, s * 1.7); g.clip(); const y = h.y - s * 0.5 + (1 - m.up) * s * 0.95; if (m.kind === 'gold' || m.tw) { g.beginPath(); g.arc(h.x, y, s * 0.56, 0, 7); g.fillStyle = m.tw ? 'rgba(199,155,255,.65)' : 'rgba(255,212,59,.7)'; g.fill(); } sprite(g, m.kind === 'spider' ? 'mon_spider_idle' : m.face, h.x, y, s * (m.kind === 'spider' ? 0.85 : 1)); g.restore(); }
      g.fillStyle = '#7b4f2a'; g.beginPath(); g.ellipse(h.x, h.y + 6, s * 0.57, s * 0.16, 0, 0, Math.PI); g.fill(); g.lineWidth = 6; g.strokeStyle = '#a8703a'; g.stroke(); }
    if (o.holes.flat().some(h => h.m && h.m.tw && !h.m.hit)) shadowText(g, '쌍둥이! 둘이 동시에 터치', W / 2, 250, 56, '#e2c8ff');
    P.forEach(p => drawHands(g, p)); if (co) coHud(g, o, need, '잡은 친구', 10); else vsHud(g, o.score, o.left);
  };
  o.bot = i => { const h = o.holes[i].find(h => h.m && !h.m.hit && h.m.kind !== 'spider' && h.m.up > 0.4); if (!h || (i && !co && T % 4 < 1.2)) return { l: [1.6, 1.9], r: [-1.6, 1.9] }; const k = h.x > Z[i].cx ? 'l' : 'r'; return { l: [1.6, 1.9], r: [-1.6, 1.9], [k]: toU(i, h.x, h.y - 75), v: 12 }; };
  return o;
}

// ───────── 몬스터전 ─────────
const MOBS = [['slime2', 14, 230], ['goblin', 20, 290], ['skeleton', 26, 310], ['lich', 32, 320], ['golem', 40, 350]];
const DRAGONS = [['아기 드래곤', 110, 190, 430], ['화난 드래곤', 160, 100, 490], ['대왕 드래곤', 220, 0, 550]];
function boss(mode) {
  const co = mode === 'co', o = { left: TIME.boss, m: [0, 1].map(() => ({ k: 0, hp: MOBS[0][1], hit: 0, dead: 0, atk: 0, next: 4 })), stg: 0, hp: 5, pow: 0, banner: 0, hits: [0, 0], ult: 0, held: 0, b: null, total: 0 };
  const spawn = () => { const D = DRAGONS[o.stg]; o.b = { hp: D[1], max: D[1], hit: 0, dead: 0, atk: null, next: 3.5 }; o.banner = 2.2; }; if (co) spawn();
  const swings = (pl, f) => { if (pl.stun > 0) return; const L = LEVELS[pl.level]; for (const h of pl.hands) if (h.sp > L.swing && h.cd <= 0) { h.cd = 0.36; f(L.dmg, h); } };
  const slash = (x, y, i, d) => { sfx.swordHit('hero'); burst(x, y, COL[i], 14, 520); };
  o.step = dt => {
    o.flash = Math.max(0, (o.flash || 0) - dt); o.banner = Math.max(0, o.banner - dt);
    if (!co) {
      o.left -= dt;
      for (const pl of P) { const m = o.m[pl.i], L = LEVELS[pl.level]; m.hit = Math.max(0, m.hit - dt * 4);
        if (m.dead > 0) { m.dead -= dt; if (m.dead <= 0) { m.k++; if (m.k >= MOBS.length) { finish({ win: pl.i, title: NAME[pl.i] + ' 승리!', a: o.m[0].k, b: o.m[1].k, unit: '마리' }); return; } m.hp = MOBS[m.k][1]; m.next = 3; m.atk = 0; } continue; }
        swings(pl, (d, h) => { m.hp -= d; m.hit = 1; o.hits[pl.i]++; slash(Z[pl.i].cx + rand(-90, 90), 430 + rand(-80, 80), pl.i, d); });
        if (m.hp <= 0) { m.dead = 0.9; m.atk = 0; sfx.good(); burst(Z[pl.i].cx, 430, '#ffd84a', 40, 700); continue; }
        if (m.atk > 0) { m.atk -= dt; if (m.atk <= 0) { m.next = rand(4.5, 6.5); if (guarding(pl)) { sfx.good(); floatText(Z[pl.i].cx, 700, '막았다!', '#8ce99a'); m.hp -= 2; m.hit = 1; } else { sfx.bad(); pl.stun = 1.6; floatText(Z[pl.i].cx, 700, '으악! 잠깐 멈춤', '#ff8a8a'); } } }
        else { m.next -= dt; if (m.next <= 0) { m.atk = L.warn; sfx.tick(); } } }
      if (o.left <= 0) { const s = i => o.m[i].k * 100 + (1 - Math.max(0, (o.m[i].k < 5 ? o.m[i].hp / MOBS[o.m[i].k][1] : 0))) * 99, a = s(0), b = s(1), same = Math.abs(a - b) < 1; finish({ win: same ? -1 : a > b ? 0 : 1, title: same ? '비겼어요!' : NAME[a > b ? 0 : 1] + ' 승리!', a: o.m[0].k, b: o.m[1].k, unit: '마리' }); }
      return;
    }
    const b = o.b; b.hit = Math.max(0, b.hit - dt * 4); if (o.banner > 0) return;
    if (b.dead > 0) { b.dead -= dt; if (b.dead <= 0) { if (o.stg === 2) finish({ win: 2, title: '드래곤을 모두 물리쳤어요!', stars: o.hp >= 4 ? 3 : o.hp >= 2 ? 2 : 1, sub: '남은 하트 ' + o.hp + '개 · 공격 ' + (o.hits[0] + o.hits[1]) + '번' }); else { o.stg++; o.hp = Math.min(5, o.hp + 1); spawn(); } } return; }
    if (o.ult > 0) { // 필살기: 둘이 같이 만세
      o.ult -= dt; o.held = P.every(p => p.up) ? o.held + dt : Math.max(0, o.held - dt * 0.5);
      if (o.held >= 1.1) { o.ult = 0; o.pow = 0; b.hp -= 40; b.hit = 1; o.flash = -0.6; o.white = 0.7; sfx.win(); sfx.glass(); burst(W / 2, 430, '#d9a7ff', 80, 1000); floatText(W / 2, 300, '합체 필살기!', '#ffe066'); } else if (o.ult <= 0) o.pow = 0.5;
    } else {
      P.forEach(pl => swings(pl, d => { b.hp -= d; b.hit = 1; o.hits[pl.i]++; o.pow = Math.min(1, o.pow + 1 / 26); slash(W / 2 + rand(-190, 190), 430 + rand(-110, 110), pl.i, d); }));
      if (b.atk) { b.atk.t -= dt; if (b.atk.t <= 0) { const w = b.atk.who, need = w === 2 ? [0, 1] : [w], safe = need.some(i => guarding(P[i])); b.atk = null; b.next = rand(4, 5.5) - o.stg * 0.4; if (safe) { sfx.good(); floatText(W / 2, 700, need.length === 2 && !need.every(i => guarding(P[i])) ? '친구가 막아 줬어요!' : '막았다!', '#8ce99a'); } else { o.hp--; o.flash = 0.45; sfx.bad(); floatText(W / 2, 700, '앗, 맞았다!', '#ff8a8a'); } } }
      else if (o.pow >= 1 && b.hp > 0) { o.ult = 7; o.held = 0; sfx.good(); speak('둘이 같이 만세!'); }
      else { b.next -= dt; if (b.next <= 0) { const w = [2, 0, 1][randInt(0, 2)], who = w === 2 ? P : [P[w]]; b.atk = { who: w, t: Math.max(...who.map(p => LEVELS[p.level].warn)), max: 0 }; b.atk.max = b.atk.t; sfx.tick(); speak(w === 2 ? '둘 다 막아!' : NAME[w] + ' 막아!'); } }
    }
    if (o.white) o.white = Math.max(0, o.white - dt); if (o.flash < 0) o.flash = 0;
    if (b.hp <= 0) { b.dead = 1.6; b.atk = null; o.ult = 0; sfx.win(); burst(W / 2, 430, '#ffd84a', 70, 900); } else if (o.hp <= 0) finish({ win: -2, title: DRAGONS[o.stg][0] + '에게 졌어요', stars: o.stg, sub: '막기 신호가 나오면 두 손을 가슴 앞에 모아요!' });
  };
  const bar = (g, x, y, w, k, c) => { panel(g, x - w / 2, y, w, 30, 'rgba(0,0,0,.6)', 15); if (k > 0) panel(g, x - w / 2 + 4, y + 4, Math.max(16, (w - 8) * k), 22, c, 11); };
  const guardMsg = (g, x, k, s = '막아! 두 손 모아!') => { g.beginPath(); g.arc(x, 430, 210 - 90 * (1 - k) + 20, 0, 7); g.lineWidth = 16; g.strokeStyle = `rgba(255,59,59,${0.6 + 0.4 * Math.sin(T * 20)})`; g.stroke(); panel(g, x - 390, 860, 780, 104, 'rgba(200,20,30,.92)'); shadowText(g, s, x, 912, 64, '#fff'); };
  o.draw = g => {
    bg(g, co ? ['bg_dungeon', 'bg_dungeon', 'bg_bossarena'][o.stg] : 'bg_dungeon', 0.08); P.forEach(p => drawBody(g, p, 0.55));
    if (!co) { for (const pl of P) { const m = o.m[pl.i], x = Z[pl.i].cx; if (m.k < 5) { const [n, hp, h] = MOBS[m.k]; sprite(g, `mon_${n}_${m.dead > 0 ? 'dead' : m.hit > 0.3 ? 'hit' : 'idle'}`, x + Math.sin(T * 40) * 10 * m.hit, 430 + Math.sin(T * 3) * 8, h); bar(g, x, 225, 420, clamp(m.hp / hp, 0, 1), '#ff4d4d'); if (m.atk > 0) guardMsg(g, x, m.atk / LEVELS[pl.level].warn); } for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x - 100 + i * 50, 285, 16, 0, 7); g.fillStyle = i < m.k ? '#ffd43b' : 'rgba(255,255,255,.3)'; g.fill(); } if (pl.stun > 0) shadowText(g, '잠깐 멈춤', x, 850, 60, '#ff8a8a'); if (guarding(pl)) shadowText(g, '방어!', x, 1015, 60, '#8ce99a'); } }
    else { const b = o.b, D = DRAGONS[o.stg], nm = b.dead > 0 ? 'boss_dead' : b.atk ? 'boss_attack' : 'boss_idle', im = D[2] ? tinted(nm, D[2]) : img(nm); if (im) { const h = D[3] * (b.dead > 0 ? 0.7 : 1 + 0.02 * Math.sin(T * 3)), w = h * (im.naturalWidth || im.width) / (im.naturalHeight || im.height); g.drawImage(im, W / 2 - w / 2 + Math.sin(T * 45) * 12 * b.hit, 720 - h, w, h); }
      shadowText(g, D[0], W / 2, 60, 52, '#ffe066'); bar(g, W / 2, 95, 760, clamp(b.hp / b.max, 0, 1), '#ff4d4d'); hearts(g, o.hp, 5, 270, 60); bar(g, W / 2, 140, 480, o.pow, '#c79bff'); text(g, '합체 필살기', W / 2, 190, 28, '#e8d4ff', 'center', 700);
      if (b.atk) { const k = b.atk.t / b.atk.max; if (b.atk.who === 2) guardMsg(g, W / 2, k, '둘 다 막아! 두 손 모아!'); else guardMsg(g, Z[b.atk.who].cx, k); }
      if (o.ult > 0) { panel(g, W / 2 - 480, 670, 960, 170, 'rgba(70,30,120,.88)'); shadowText(g, '둘이 같이 만세! 버텨!', W / 2, 730, 70, '#ffe066'); bar(g, W / 2, 785, 700, clamp(o.held / 1.1, 0, 1), '#ffe066'); }
      P.forEach(p => { if (guarding(p)) shadowText(g, '방어!', Z[p.i].cx, 1015, 60, '#8ce99a'); }); if (o.banner > 0) banner(g, o.stg + 1 + '번째 ' + D[0], '팔을 크게 휘둘러 공격!'); if (o.white > 0) { g.fillStyle = `rgba(255,255,255,${o.white})`; g.fillRect(0, 0, W, H); } }
    P.forEach(p => drawHands(g, p)); if (!co) vsHud(g, null, o.left); if (o.flash > 0) { g.fillStyle = `rgba(255,60,60,${o.flash * 0.6})`; g.fillRect(0, 0, W, H); }
  };
  o.bot = i => { const pl = P[i], m = o.m[i], a = co ? o.b.atk && (o.b.atk.who === 2 || o.b.atk.who === i) : m.atk > 0; if (co && o.ult > 0) return { l: [0.7, -1.7], r: [-0.7, -1.7], v: 12 }; if (a) return i && !co && m.k === 1 ? {} : { l: [0.2, 0.4], r: [-0.2, 0.4], v: 12 }; const w = Math.sin(T * (i ? 6 : 7)); return { l: [1.2 + w, -0.2 + w], r: [-1.2 + w, -0.2 - w], v: 14 }; };
  return o;
}
const GAMES = { ninja, mole, boss };

// ───────── 점수판 ─────────
function vsHud(g, sc, left) {
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(W / 2 - 4, 200, 8, H); panel(g, W / 2 - 130, 20, 260, 150); text(g, '남은 시간', W / 2, 50, 28, '#cfe3ff', 'center', 700); shadowText(g, String(Math.max(0, Math.ceil(left))), W / 2, 112, 96, left <= 10 ? '#ff6b6b' : '#fff');
  [0, 1].forEach(i => { const x = Z[i].cx; panel(g, x - 230, 20, 460, 130, COL[i] + 'dd'); text(g, NAME[i] + ' · ' + LEVELS[P[i].level].name, x, 50, 30, '#fff', 'center', 700); if (sc) shadowText(g, String(sc[i]), x, 105, 80, '#fff'); else shadowText(g, G.m[i].k + ' / 5 마리', x, 105, 62, '#fff'); if (P[i].stun > 0 && sc) shadowText(g, '잠깐 멈춤', x, 230, 60, '#ff8a8a'); });
}
function coHud(g, o, need, label, lim) {
  panel(g, W / 2 - 330, 20, 660, 130); text(g, `${o.stg + 1}단계 / 3`, W / 2, 50, 30, '#cfe3ff', 'center', 700); shadowText(g, `${label} ${Math.min(o.got, need[o.stg])} / ${need[o.stg]}`, W / 2, 103, 62, '#fff'); hearts(g, o.hp, 5, 270, 60); text(g, `놓침 ${o.miss} / ${lim}`, W - 60, 60, 34, '#fff', 'right', 800);
  if (o.banner > 0) banner(g, o.stg + 1 + '단계!', '하트 1개를 얻었어요'); if (o.flash > 0) { g.fillStyle = `rgba(255,60,60,${o.flash * 0.6})`; g.fillRect(0, 0, W, H); }
}
function banner(g, a, b) { panel(g, W / 2 - 560, 380, 1120, 260, 'rgba(8,12,40,.88)', 50); shadowText(g, a, W / 2, 480, 96, '#ffe066'); text(g, b, W / 2, 580, 44, '#fff', 'center'); }

// ───────── 화면 그리기 ─────────
const RULES = { ninja: ['팔을 빠르게 휘둘러 과일을 베요', '빨간 동그라미 몬스터는 베지 않기'], mole: ['올라온 친구를 손으로 터치해요', '거미는 만지지 않기'], boss: ['팔을 크게 휘둘러 공격해요', '빨간 신호가 나오면 두 손을 가슴 앞에 모아 막기'] };
const SCREEN = {
  start(g) { bg(g, 'bg_village', 0.42); sprite(g, 'chr_warrior', 250, 560, 400); sprite(g, 'chr_mage', 1670, 560, 400); shadowText(g, 'MOSESS_FOR', W / 2, 260, 130, '#fff'); shadowText(g, '2인용', W / 2, 410, 120, '#ffe066'); text(g, '과일 닌자 · 두더지 · 몬스터전을 둘이서!', W / 2, 530, 48, '#fff', 'center'); text(g, CAM.status || '둘이 나란히, 카메라에서 2.5~3m 떨어져 팔이 부딪히지 않게 서요', W / 2, 620, 40, CAM.status ? '#ffe066' : '#cfe3ff', 'center', 700); if (CAM.err) { panel(g, 260, 985, 1400, 76, 'rgba(180,20,30,.9)'); text(g, CAM.err, W / 2, 1024, 34, '#fff', 'center', 700, 1340); } else text(g, '영상은 저장하거나 보내지 않고 이 기기 안에서만 써요', W / 2, 1024, 30, '#ffffffcc', 'center', 700); },
  setup(g) { bg(g, 'bg_village', 0.5); shadowText(g, '각자 난이도를 골라요', W / 2, 80, 76, '#ffe066'); text(g, CAM.demo ? '시범이라 버튼을 눌러 골라 주세요' : '손을 버튼 위에 1초 올려 두세요 (눌러도 돼요)', W / 2, 155, 38, '#fff', 'center', 700);
    [0, 1].forEach(i => { shadowText(g, NAME[i], i ? 1450 : 470, 265, 64, COL[i]); text(g, P[i].ok ? '✔ ' + LEVELS[P[i].level].name + ' 준비 완료!' : here(i) ? '골라 주세요' : '아직 안 보여요. 화면 안으로!', i ? 1450 : 470, 890, 44, P[i].ok ? '#8ce99a' : here(i) ? '#fff' : '#ff8a8a', 'center'); }); btns.forEach(b => { b.sel = P[b.who].ok && P[b.who].level === b.lv; }); preview(g, W / 2 - 210, 330, 420); },
  select(g) { bg(g, 'bg_playground', 0.45); shadowText(g, '무엇을 할까요?', W / 2, 90, 80, '#ffe066'); text(g, `${NAME[0]} ${LEVELS[P[0].level].name}  ·  ${NAME[1]} ${LEVELS[P[1].level].name}`, W / 2, 185, 40, '#fff', 'center', 700); preview(g, 1640, 40, 240); },
  count(g) { G.draw(g); const n = 5 - (T - S_t); g.fillStyle = 'rgba(8,12,40,.86)'; g.fillRect(0, 0, W, H); shadowText(g, INFO[G.id][0] + (G.mode === 'co' ? ' 협동' : ' 대결'), W / 2, 250, 90, '#ffe066'); RULES[G.id].forEach((r, i) => text(g, (i ? '⚠ ' : '✔ ') + r, W / 2, 380 + i * 75, 50, i ? '#ffc9c9' : '#fff', 'center')); shadowText(g, n > 3 ? '준비!' : String(Math.max(1, Math.ceil(n))), W / 2, 740, 240, '#fff'); },
  play(g) { G.draw(g); if (G.pause) { g.fillStyle = 'rgba(8,12,40,.7)'; g.fillRect(0, 0, W, H); shadowText(g, '잠깐 멈췄어요', W / 2, 330, 96, '#ffe066'); text(g, G.pause, W / 2, 440, 54, '#fff', 'center'); preview(g, W / 2 - 320, 520, 640); } },
  result(g) { const r = G.res, co = G.mode === 'co'; bg(g, r.win === -2 ? 'bg_night' : 'bg_stadium', 0.45); shadowText(g, r.title, W / 2, 130, 110, r.win >= 0 && r.win < 2 ? COL[r.win] : '#ffe066');
    if (co) { for (let i = 0; i < 3; i++) star(g, W / 2 - 190 + i * 190, 330, 82, i < r.stars ? '#ffd43b' : 'rgba(255,255,255,.22)'); text(g, r.sub, W / 2, 490, 52, '#fff', 'center'); if (r.score !== undefined) text(g, `함께 모은 점수 ${r.score}점` + (r.score > r.best ? ' · 새 기록!' : ` · 최고 ${r.best}점`), W / 2, 580, 48, '#8ce99a', 'center'); sprite(g, r.win === 2 ? 'chr_win' : 'chr_sad', W / 2, 710, 190); }
    else [0, 1].forEach(i => { const x = Z[i].cx, w = r.win === i; panel(g, x - 330, 230, 660, 540, w ? COL[i] + 'ee' : 'rgba(8,12,40,.7)', 50); text(g, NAME[i], x, 290, 46, '#fff', 'center'); sprite(g, w || r.win === -1 ? 'chr_win' : 'chr_ok', x, 480, 270); shadowText(g, (i ? r.b : r.a) + r.unit, x, 690, 100, '#fff'); }); },
};
let prev = performance.now();
function frame(ms) {
  const dt = Math.min(0.05, (ms - prev) / 1000); prev = ms; T = ms / 1000;
  try {
    detect(ms); updateBodies(dt); stepBtns(dt); updateParticles(dt);
    if (S === 'setup' && P.every(p => p.ok)) { if (!P.okT) P.okT = T; if (T - P.okT > 1) { P.okT = 0; go('select'); } } else P.okT = 0;
    if (S === 'count' && T - S_t >= 5) { go('play'); sfx.win(); }
    if (S === 'play') { const miss = [0, 1].filter(i => !here(i)); G.missT = miss.length ? G.missT + dt : 0; G.pause = G.missT > 1.3 || (G.pause && miss.length) ? miss.map(i => NAME[i]).join(', ') + '가 안 보여요. 화면 안으로 들어오면 이어져요' : ''; if (!G.pause) G.step(dt); }
    fitStage(); SCREEN[S](ctx); if (['setup', 'select', 'result'].includes(S) && !CAM.demo) P.forEach(p => drawHands(ctx, p, 40)); drawBtns(ctx); if (['setup', 'select', 'result'].includes(S) && !CAM.demo) P.forEach(p => drawHands(ctx, p, 22)); drawParticles(ctx);
    if (CAM.on && !CAM.demo && S === 'setup') text(ctx, `인식 속도 1초에 ${CAM.fps}번` + (CAM.fps && CAM.fps < 10 ? ' · 느려요. 다른 프로그램을 꺼 주세요' : ''), W / 2, 1040, 28, CAM.fps < 10 ? '#ffc9c9' : '#ffffffaa', 'center', 700);
  } catch (e) { console.error(e); }
  const l = document.getElementById('loading'); if (l) { const q = imgProgress(), k = q.total ? q.done / q.total : 0; document.getElementById('loadBar').style.width = Math.round(k * 100) + '%'; if (k >= 1 || ms > 40000) l.remove(); }
  requestAnimationFrame(frame);
}
window.addEventListener('keydown', e => { const k = /^Key/.test(e.code) ? e.code[3] : e.key; if (e.ctrlKey || e.metaKey || e.altKey) return; if (k === 'F' && !e.repeat) window.toggleFullscreen(); if (k === 'N') Music.toggle(); if (k === 'Escape' && (S === 'play' || S === 'count')) go('select'); if (S === 'start' && k === 'Enter' && !CAM.status) { unlockAudio(); startCam(); } });
let wake = null; const keep = async () => { try { wake = await navigator.wakeLock.request('screen'); } catch (e) { /* 무시 */ } }; document.addEventListener('visibilitychange', () => { if (!document.hidden) keep(); }); keep();
go('start'); requestAnimationFrame(frame);
window.__2p = { get S() { return S; }, get G() { return G; }, P, CAM, go, begin, assign, get T() { return T; } }; // 점검용
