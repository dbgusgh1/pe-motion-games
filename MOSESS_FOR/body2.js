// 운동(전신) 게임 5종: 야구게임(오른손만) / 무궁화 꽃이 피었습니다 / 소 피하기 / 벽 통과하기 / 벽돌깨기 벽돌깨기
// 정밀한 손끝 조준 대신, 몸 전체의 위치·큰 동작만 보도록 만들어 떨림에 강하게 했음. 모두 20스테이지, 하트 5개, 스코어보드.
import { W, H, playSample, sprite, img, rr, text, shadowText, sfx, burst, floatText, rand, randInt, shuffle, clamp } from './core.js';
import { input } from './hand.js';
import { pose, visible } from './pose.js';
import { setBodyMode } from './body.js';
import { hud, banner, stageStep, stageClear, loseHeart, initCommon, brainCfg } from './brain.js';
import { gameShell } from './touch.js';

const mcfg = (o) => brainCfg({ backTo: 'move', ...o });
const flashRed = (g, sc) => { if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); } };
const TITLES = (arr, fallback) => (i) => arr[i] || fallback + ' ' + (i + 1);
const lerp = (a, b, t) => a + (b - a) * t;

// ── 전신 모드 켜고 끄기 (이 게임들은 멀리 서서 하는 게임) ──
function withBody(cfg) {
  const onEnter = cfg.onEnter, onLeave = cfg.onLeave;
  return { ...cfg,
    onEnter(sc) { sc.hadBody = input.bodyMode; sc.bodyNote = 0; if (input.mode === 'camera' && !input.bodyMode) { setBodyMode(true); sc.bodyNote = 3.5; } onEnter && onEnter(sc); },
    onLeave(sc) { if (input.mode === 'camera' && sc.hadBody === false && input.bodyMode) setBodyMode(false); onLeave && onLeave(sc); },
    readyDraw(g, sc, t) {
      cfg.readyDraw && cfg.readyDraw(g, sc, t);
      if (input.mode === 'mouse') text(g, '마우스 체험: 마우스로 몸을 대신해요 (카메라 전신 모드에서 진짜로 해요)', W / 2, 1000, 34, '#ffe066', 'center');
      if (sc.bodyNote > 0) { sc.bodyNote -= 1 / 60; g.save(); g.globalAlpha = Math.min(1, sc.bodyNote / 0.6); rr(g, W / 2 - 700, 300, 1400, 360, 50); g.fillStyle = 'rgba(8,12,40,.92)'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#51cf66'; g.stroke();
        shadowText(g, '전신 모드로 들어갑니다', W / 2, 420, 88, '#8ce99a'); text(g, '카메라에서 두세 걸음 떨어져 머리부터 발끝까지 보이게 서요', W / 2, 540, 42, '#fff', 'center'); g.restore(); }
    },
  };
}
// 지금 내 몸 위치: 전신 모드면 어깨 중심, 마우스 체험이면 마우스
function me() {
  if (input.bodyMode && input.body && input.body.ok) return { ok: true, x: input.body.x, y: input.body.y };
  if (input.mode === 'mouse' && input.hands[0]) return { ok: true, x: input.hands[0].x, y: input.hands[0].y, mouse: true };
  return { ok: false };
}
// 기준 자세 맞추기: 안내가 뜨는 동안 평균 위치를 재서 '가운데·서 있는 높이'로 삼음
// 허리 위치(전신 모드에서 엉덩이가 보일 때). 안 보이면 null
// 층간소음 벽돌깨기용: 두 손(손목) 가운데가 몸 중심에서 벗어난 만큼을 2.2배로 키워 받침 위치로 씀. 팔만 뻗어도 화면 끝까지 닿게
function handAim() {
  const m = me(); if (!m.ok || m.mouse) return m;
  const hs = input.hands.filter(h => h.id === 'bL' || h.id === 'bR'); if (!hs.length) return { ok: false };
  const hx = hs.reduce((s, h) => s + h.x, 0) / hs.length;
  return { ok: true, x: W / 2 + (hx - m.x) * 2.2, y: m.y };
}
function waist() { const b = input.bodyMode && input.body; return b && b.ok && b.hx !== undefined ? { ok: true, x: b.hx, y: b.hy } : null; }
function calibrate(sc, dt, getter = me) { const m = getter(); if (!m.ok) return; sc.cal = sc.cal || { x: 0, y: 0, n: 0 }; const c = sc.cal; c.n++; c.x += (m.x - c.x) / c.n; c.y += (m.y - c.y) / c.n; }
const calOf = (sc) => (sc.cal && sc.cal.n > 5 ? sc.cal : { x: W / 2, y: input.mode === 'mouse' ? H / 2 : H * 0.4 });
// 오른손: 전신 모드는 오른쪽 손목('bR'), 손 인식 모드는 손 라벨 'Right', 마우스는 하나뿐인 손
function rightHand() {
  if (input.mode === 'mouse') return input.hands[0] || null;
  return input.hands.find(h => h.id === 'bR') || input.hands.find(h => h.label === 'Right') || null;
}

// ═════════════ 1. 야구게임 (오른손만) ═════════════
const BALL = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, n: 20 + i, t: Math.max(0.5, 1.1 - i * 0.032), gap: Math.max(0.45, 1.0 - i * 0.03), conc: i < 6 ? 1 : i < 13 ? 2 : 3, spike: i < 2 ? 0 : Math.min(0.4, 0.2 + i * 0.01), minSpeed: 250 + i * 12,
  title: TITLES(['공이 다가와요', '조금 더 빨리', '두 개가 와요', '다른 물건 조심'], '야구게임')(i), rule: i < 5 ? '오른손으로 다가오는 공을 휙! 쳐내요' : '야구공만 쳐요! 다른 물건은 안 돼요',
}));
BALL.forEach(s => { s.rule = s.spike > 0 ? '야구공만 치세요! 다른 물건은 그냥 두세요' : '오른손으로 야구공을 치세요'; });
const DECOYS = ['obj_decoy_1', 'obj_decoy_2', 'obj_decoy_3', 'obj_decoy_4', 'obj_decoy_5', 'obj_decoy_6']; // 찌그러진 캔 · 축구공 · 농구공 · 책가방 · 볼펜 · 지우개
const BAT_L = 340; // 방망이 길이(px): 손에서 끝까지
function batDist(r, ang, b) { // 공 중심이 방망이(선분)에서 얼마나 떨어져 있는지
  const vx = Math.sin(ang) * BAT_L, vy = -Math.cos(ang) * BAT_L, t = clamp(((b.x - r.x) * vx + (b.y - r.y) * vy) / (vx * vx + vy * vy), 0, 1);
  return Math.hypot(r.x + vx * t - b.x, r.y + vy * t - b.y);
}
const OX = 987, OY = 381; // 그림 속 투수의 공 쥔 손 위치 (공이 여기서 던져짐)
export function createBallScene(app) {
  const beginStage = (sc) => { sc.S = BALL[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.balls = []; sc.spawned = 0; sc.spT = 0.6; sc.hits = 0; sc.prevR = null; sc.rSpeed = 0; sc.rvx = 0; sc.swingT = 0; sc.batAng = 0.5; };
  const cfg = withBody(mcfg({
    board: 'ball', hero: 'chr_ball', heroH: 380, title: '야구게임', titleIcon: 'chr_ball', unit: '공',
    rules: [['치기', '오른손으로 방망이를 휘두르세요'], ['주의', '야구공만 쳐요! 다른 물건은 안 돼요']],
    init(sc) { initCommon(sc, BALL.length); beginStage(sc); },
    step(sc, dt) {
      if (sc.b.mode === 'intro') calibrate(sc, dt);
      if (stageStep(sc, dt, beginStage, '대단해요! 야구게임를 모두 클리어')) return;
      const S = sc.S, r = rightHand();
      if (r) { if (sc.prevR) { const dx = r.x - sc.prevR.x, dy = r.y - sc.prevR.y, dd = Math.max(dt, 1 / 120); sc.rSpeed += (Math.hypot(dx, dy) / dd - sc.rSpeed) * Math.min(1, dt * 14); sc.rvx += (dx / dd - sc.rvx) * Math.min(1, dt * 10); } sc.prevR = { x: r.x, y: r.y }; } else { sc.rSpeed = 0; sc.rvx = 0; }
      sc.swingT = Math.max(0, sc.swingT - dt);
      sc.batAng = sc.swingT > 0 ? lerp(-1.5, 0.6, sc.swingT / 0.22) : clamp(0.5 - sc.rvx * 0.0004, -0.9, 1.3); // 평소엔 어깨에 걸친 듯 살짝 기울고, 휘두르면 뒤로 젖혀지고, 치면 쓱 돌아감
      sc.spT -= dt;
      if (sc.spawned < S.n && sc.balls.length < S.conc && sc.spT <= 0) {
        sc.spT = S.gap * rand(0.8, 1.2); sc.spawned++;
        let x, y, k = 0; do { x = rand(330, W - 330); y = rand(330, 820); k++; } while (k < 12 && sc.balls.some(b => Math.hypot(b.tx - x, b.ty - y) < 330));
        playSample('sfx_ball_throw', 0.9); // 투수가 던지기 시작하는 순간 소리
        sc.balls.push({ tx: x, ty: y, x: OX, y: OY, curve: rand(-140, 140), spin: rand(-9, 9), age: 0, T: S.t, spike: Math.random() < S.spike, decoy: DECOYS[randInt(0, DECOYS.length - 1)], state: 'fly', vx: 0, vy: 0 });
      }
      for (const b of sc.balls) {
        if (b.state === 'out') { b.x += b.vx * dt; b.y += b.vy * dt; b.age += dt; continue; }
        b.age += dt; const z = 1 - b.age / b.T, rad = lerp(150, 24, clamp(z, 0, 1)), pr = 1 - clamp(z, 0, 1);
        b.x = OX + (b.tx - OX) * pr + Math.sin(pr * Math.PI) * b.curve; b.y = OY + (b.ty - OY) * pr; // 투수 손에서 목표 지점으로 날아옴 (살짝 휘어서)
        if (z < 0.4 && r && batDist(r, sc.batAng, b) < rad * 0.9 + 25 && sc.rSpeed > S.minSpeed) {
          sc.swingT = 0.22;
          if (b.spike) { b.state = 'dead'; loseHeart(sc, '야구공만 쳐요!'); burst(b.x, b.y, '#ff6b6b', 30, 700); }
          else { b.state = 'out'; b.age = 0; b.vx = (b.x - W / 2) * 3 + rand(-200, 200); b.vy = -900; sc.hits++; sc.score += 10 + Math.round((0.3 - z) * 40); sc.combo++; { if (!playSample('sfx_bat_hit', 1, rand(0.97, 1.03))) sfx.kang(); } burst(b.x, b.y, '#ffd84a', 26, 700); floatText(b.x, b.y - 100, '깡!', '#fff'); }
        } else if (z <= 0) { b.state = 'dead'; if (!b.spike) loseHeart(sc, '놓쳤어요!'); }
      }
      sc.balls = sc.balls.filter(b => b.state !== 'dead' && !(b.state === 'out' && b.age > 0.7));
      if (sc.spawned >= S.n && !sc.balls.length) stageClear(sc);
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '쳐낸 공 ' + sc.hits + ' / ' + sc.spawned); flashRed(g, sc);
      if (sc.b.mode === 'fight') {
        for (const b of sc.balls) {
          const z = b.state === 'out' ? 0 : clamp(1 - b.age / b.T, 0, 1), rad = b.state === 'out' ? 110 * (1 - b.age / 0.7) + 30 : lerp(150, 24, z);
          g.save(); g.translate(b.x, b.y); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 20; g.shadowOffsetY = 10;
          if (b.spike) { g.shadowColor = 'transparent'; sprite(g, b.decoy, 0, 0, rad * 2.3, { rot: b.age * b.spin * 0.5 }); }
          else { g.shadowColor = 'transparent'; sprite(g, 'obj_baseball', 0, 0, rad * 2.1, { rot: b.age * b.spin }); } // 직접 만든 야구공 그림
          if (b.state === 'fly') { g.beginPath(); g.arc(0, 0, lerp(150, 24, 0.3) + 40, 0, 7); g.setLineDash([10, 10]); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.45)'; g.stroke(); g.setLineDash([]); } // 이 크기가 되면 칠 수 있음
          g.restore();
        }
        const r = rightHand(), bat = img('obj_bat');
        if (r && bat) { const hh = 380, w0 = bat.naturalWidth * hh / bat.naturalHeight; g.save(); g.translate(r.x, r.y); g.rotate(sc.batAng); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 14; g.shadowOffsetY = 6; g.drawImage(bat, -w0 / 2, -hh + 36, w0, hh); g.restore(); sprite(g, 'hand_fist_R', r.x, r.y + 6, 96); }
        else if (r) { g.beginPath(); g.arc(r.x, r.y, 46, 0, 7); g.fillStyle = 'rgba(255,214,64,.9)'; g.fill(); }
        for (const h of input.hands) if (h !== r) { g.save(); g.globalAlpha = 0.45; sprite(g, 'hand_open_' + ((h.id === 'bL' || h.label === 'Left') ? 'L' : 'R'), h.x, h.y, 150); g.restore(); } // 안 쓰는 손은 흐리게
        text(g, '오른손으로 방망이를 휘둘러요', W / 2, 1030, 34, 'rgba(255,255,255,.8)', 'center');
      }
      banner(g, sc, S);
    },
  }));
  const sc = gameShell(app, cfg);
  Object.defineProperty(sc, 'hideCursor', { configurable: true, get: () => sc.phase === 'play' }); // 게임 중에는 방망이와 손을 직접 그림
  return sc;
}

// ═════════════ 2. 무궁화 꽃이 피었습니다 ═════════════
const FREEZE = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, goal: 7 + i * 0.5, song: Math.max(2.4, 5.2 - i * 0.14), hold: Math.min(2.6, 1.4 + i * 0.07), strict: Math.min(1, 0.45 + i * 0.03), fake: i >= 8 ? Math.min(0.5, 0.15 + (i - 8) * 0.03) : 0,
  title: TITLES(['꽃이 피었습니다', '조금 더 빨리', '술래가 빨라져요', '속임수 술래'], '무궁화 도전')(i), rule: '노래가 나올 때 걸어가고, 술래가 돌아보면 얼음!',
}));
FREEZE.forEach(s => { s.rule = '노래가 나오면 걷고, 돌아보면 멈추세요'; });
const FREEZE_Q_RULE = '노래가 나오면 팔을 흔들고, 돌아보면 멈추세요';
const SW_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const ARM_IDX = [13, 14, 15, 16]; // 층간소음 버전: 팔꿈치·손목만 (제자리 걸음처럼 쿵쿵 소리 나는 움직임은 안 봄)
const VOICE_LEN = 5.76; // mugunghwa_voice.mp3 의 길이(초)
let voice = null;
function voiceStart(rate) { // 처음 빠르기(rate)로 부르기 시작. 부르는 도중 빠르기는 voiceRate로 바꿈
  try {
    if (!voice) { voice = new Audio('assets/mugunghwa_voice.mp3'); voice.preservesPitch = true; voice.mozPreservesPitch = true; voice.webkitPreservesPitch = true; }
    voice.preservesPitch = true; voice.currentTime = 0; voice.volume = 0.95;
    voice.playbackRate = rate;
    const p = voice.play(); if (p && p.catch) p.catch(() => {});
  } catch (e) { }
}
function voiceStop() { try { if (voice) voice.pause(); } catch (e) { } }
function voiceRate(rate) { try { if (voice && Math.abs(voice.playbackRate - rate) > 0.01) voice.playbackRate = rate; } catch (e) { } }
// 한 번 부를 때마다 빠르기 패턴을 새로 고름 (다이나믹하게). a = 앞부분 빠르기, b = 뒷부분 빠르기, f = 앞부분이 노래에서 차지하는 비율
//  보통 / 느리게 시작해서 확 빨라짐 / 처음부터 아주 빠르게 / 빠르다가 끝에 느릿느릿(속임수). 스테이지가 오를수록 빠른 패턴이 더 자주 나옴
function songPlan(S) {
  const avg = VOICE_LEN / S.song, up = clamp((S.no - 1) / 19, 0, 1), r = Math.random();
  let a, b, f = 0.5;
  if (r < 0.25 - 0.1 * up) { a = b = avg * rand(0.9, 1.15); }
  else if (r < 0.55) { a = avg * rand(0.55, 0.75); b = avg * rand(1.8, 2.4); f = rand(0.35, 0.6); }
  else if (r < 0.8) { a = b = avg * rand(1.6, 2.2); }
  else { a = avg * rand(1.5, 2.0); b = avg * rand(0.55, 0.75); f = rand(0.55, 0.8); }
  a = clamp(a, 0.6, 3.4); b = clamp(b, 0.6, 3.4);
  const t1 = VOICE_LEN * f / a; return { a, b, f, t1, len: t1 + VOICE_LEN * (1 - f) / b };
}
// 노래 시작 후 pt초일 때 노래가 얼마나 불렸는지 (0~1)
const songPos = (p, pt) => clamp((pt < p.t1 ? pt * p.a : VOICE_LEN * p.f + (pt - p.t1) * p.b) / VOICE_LEN, 0, 1);
export function createFreezeScene(app, quiet = false) {
  const IDX = quiet ? ARM_IDX : SW_IDX;
  const pts = () => { if (!pose.lm) return null; const a = pose.lm; return IDX.map(i => a[i] && (a[i].visibility ?? 1) > 0.3 ? [a[i].x, a[i].y, a[i].visibility ?? 1] : null); };
  const swOf = () => { const a = pose.lm; return a && a[11] && a[12] ? Math.max(0.05, Math.hypot(a[11].x - a[12].x, a[11].y - a[12].y)) : 0; };
  // 움직임 크기 (어깨너비/초). en = 몸 점들의 평균 속도, pk = 가장 빨리 움직인 점 하나의 속도 (팔 하나만 움직여도 잡히게)
  const energy = (sc, dt) => {
    let e = 0, pk = 0;
    if (input.mode === 'mouse') { const h = input.hands[0]; if (h && sc.pm) e = Math.hypot(h.x - sc.pm.x, h.y - sc.pm.y) / Math.max(dt, 1 / 120) / 700; if (h) sc.pm = { x: h.x, y: h.y }; pk = e; }
    else { const p = pts(), swd = swOf(); if (p && sc.pp && swd) { let s = 0, c = 0; p.forEach((q, i) => { const o = sc.pp[i]; if (q && o) { const v = Math.hypot(q[0] - o[0], q[1] - o[1]) / swd / Math.max(dt, 1 / 120); s += v; c++; if (q[2] > 0.6 && o[2] > 0.6) pk = Math.max(pk, v); } }); e = c ? s / c : 0; } sc.pp = p;
      if (p) sc.ps = sc.ps ? p.map((q, i) => (q && sc.ps[i] ? [sc.ps[i][0] + (q[0] - sc.ps[i][0]) * 0.5, sc.ps[i][1] + (q[1] - sc.ps[i][1]) * 0.5, q[2]] : q)) : p; } // 떨림을 줄인 자세 (얼음 자세와 비교용)
    sc.en += (e - sc.en) * Math.min(1, dt * 8); sc.pk += (pk - sc.pk) * Math.min(1, dt * 10); return sc.en;
  };
  // 얼음 자세에서 벗어난 정도: 돌아본 순간 기억해 둔 자세와 지금 자세에서 가장 많이 옮겨 간 점의 거리 (어깨너비 단위). 천천히 슬금슬금 움직여도 쌓임
  const drift = (sc) => { const swd = swOf(); if (!sc.snap || !sc.ps || !swd) return 0; let m = 0; sc.ps.forEach((q, i) => { const o = sc.snap[i]; if (q && o && q[2] > 0.6 && o[2] > 0.6) m = Math.max(m, Math.hypot(q[0] - o[0], q[1] - o[1]) / swd); }); return m; };
  // 한 걸음 = 두 발(안 보이면 두 무릎)의 높이가 번갈아 바뀜. 몸통 길이 기준 7% 이상 차이 나면 그쪽 발을 든 것으로 봄
  const legStep = (sc) => {
    const a = pose.lm, ok = (i) => a && a[i] && (a[i].visibility ?? 1) > 0.5;
    const pair = ok(27) && ok(28) ? [27, 28] : ok(25) && ok(26) ? [25, 26] : null;
    if (!pair || !ok(11) || !ok(12) || !ok(23) || !ok(24)) { sc.legs = false; return false; }
    sc.legs = true;
    const tl = Math.max(0.05, Math.hypot((a[11].x + a[12].x) / 2 - (a[23].x + a[24].x) / 2, (a[11].y + a[12].y) / 2 - (a[23].y + a[24].y) / 2));
    const d = (a[pair[0]].y - a[pair[1]].y) / tl, T = 0.07, side = d < -T ? 'L' : d > T ? 'R' : null;
    if (side && side !== sc.lastSide) { sc.lastSide = side; return true; }
    return false;
  };
  const STEP_GAIN = 0.55; // 한 걸음에 나아가는 양 (예전 '1초 걷기 = 1'과 비슷하게: 보통 1초에 2걸음 안팎)
  const beginStage = (sc) => { sc.S = quiet ? { ...FREEZE[sc.stage], rule: FREEZE_Q_RULE } : FREEZE[sc.stage]; sc.b = { mode: 'intro', t: 3.2 }; sc.prog = 0; sc.phase2 = 'song'; sc.pt = 0; sc.plan = songPlan(sc.S); sc.songLen = sc.plan.len; sc.voiceOn = false; sc.caught = 0; sc.noise = null; sc.nz = 0; sc.nn = 0; sc.en = 0; sc.pk = 0; sc.pz = 0; sc.pp = null; sc.ps = null; sc.snap = null; sc.pm = null; sc.fakeT = 0; };
  const cfg = withBody(mcfg({
    backTo: 'move', board: quiet ? 'freezequiet' : 'freeze', hero: quiet ? 'moogoong_back' : 'moogoong_turn', heroH: 400, title: quiet ? '무궁화 꽃이 피었습니다 (층간소음)' : '무궁화 꽃이 피었습니다', titleIcon: 'moogoong_turn', unit: quiet ? '번' : '걸음',
    rules: quiet ? [['팔 흔들기', '노래가 나오면 팔을 흔들어요 (발은 가만히)'], ['얼음', '돌아보면 팔도 멈춰요']] : [['걷기', '노래가 나오면 무릎을 번갈아 들며 제자리 걸음'], ['얼음', '돌아보면 손끝 하나도 움직이지 마요']],
    init(sc) { initCommon(sc, FREEZE.length); beginStage(sc); },
    onLeave() { voiceStop(); },
    step(sc, dt) {
      const e = energy(sc, dt), stepped = !quiet && input.mode === 'camera' && legStep(sc);
      if (sc.b.mode === 'intro') { sc.nz += e; sc.pz += sc.pk; sc.nn++; } // 안내 동안 가만히 서 있으며 '기본 떨림'을 잼
      if (stageStep(sc, dt, beginStage, '대단해요! 무궁화 꽃이 피었습니다를 모두 클리어')) return;
      const S = sc.S;
      if (sc.noise === null) { // 판정 기준 (어깨너비/초). 얼음 기준은 걷기 기준보다 확실히 낮게: 살살 걸어도 걸리게
        sc.noise = sc.nn > 10 ? sc.nz / sc.nn : 0.3; const pn = sc.nn > 10 ? sc.pz / sc.nn : 0.6;
        sc.walk = sc.noise * 2 + (quiet ? 0.45 : 0.7);
        sc.stop = sc.noise * 1.6 + (quiet ? 0.3 : 0.4) - S.strict * 0.1;     // 평균 움직임 (예전: 떨림×2 + 0.9~1.2)
        sc.stopPk = pn * 1.8 + 1.1 - S.strict * 0.3;                         // 가장 많이 움직인 점 하나 (손·발 하나만 움직여도)
        sc.driftMax = 0.3 - S.strict * 0.08;                                 // 얼음 자세에서 벗어난 거리: 어깨너비의 26% → 22%
      }
      sc.pt += dt;
      if (sc.b.mode !== 'fight') voiceStop();
      if (sc.phase2 === 'song') {
        if (!sc.voiceOn && sc.b.mode === 'fight') { sc.voiceOn = true; voiceStart(sc.plan.a); }
        if (sc.voiceOn) voiceRate(sc.pt < sc.plan.t1 ? sc.plan.a : sc.plan.b); // 부르는 도중 빠르기 바꾸기
        if (!quiet && input.mode === 'camera' && sc.legs) { if (stepped) { sc.prog += STEP_GAIN; sc.stepFx = 0.25; } } // 다리가 보이면 걸음 수로
        else if (e > sc.walk) sc.prog += dt * Math.min(1.6, Math.sqrt(e / sc.walk)); // 층간소음·마우스·다리가 안 보일 때는 움직임 크기로
        if (sc.pt >= sc.songLen) { if (Math.random() < S.fake && !sc.fakeT) { sc.fakeT = 0.5; sc.songLen += 0.5; } else { sc.phase2 = 'turn'; sc.pt = 0; sc.caught = 0; sc.voiceOn = false; voiceStop(); sfx.tick(); } }
        if (sc.prog >= S.goal) stageClear(sc, Math.round(S.goal));
      } else {
        if (sc.pt > 0.35 && !sc.snap && sc.ps) sc.snap = sc.ps.map(q => q && [...q]); // 얼음 자세 기억
        const moved = stepped || e > sc.stop || (input.mode === 'camera' && (sc.pk > sc.stopPk || drift(sc) > sc.driftMax));
        if (stepped && sc.pt > 0.35) sc.caught = Math.max(sc.caught, 0.3); // 얼음 중에 발을 들면 바로 걸림
        if (sc.pt > 0.35) { if (moved) { sc.caught += dt; if (sc.caught > 0.3) { sc.prog = Math.max(0, sc.prog - 2); loseHeart(sc, '움직였어요! 걸렸어요'); sc.caught = -1; } } else sc.caught = Math.max(0, sc.caught - dt); }
        if (sc.pt >= S.hold && sc.hearts > 0) { sc.phase2 = 'song'; sc.snap = null; sc.pt = 0; sc.plan = songPlan(S); sc.songLen = sc.plan.len; sc.voiceOn = false; sc.caught = 0; sfx.good(); sc.score += 5; }
      }
      if (sc.fakeT > 0) sc.fakeT -= dt;
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '목표까지 ' + Math.round(clamp(sc.prog / S.goal, 0, 1) * 100) + '%'); flashRed(g, sc);
      if (sc.b.mode === 'intro') text(g, quiet ? '지금은 팔을 내리고 가만히 있어요 (기본 떨림을 재는 중)' : '지금은 가만히 서 있어요 (기본 떨림을 재는 중)', W / 2, 800, 42, '#ffe066', 'center');
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        const turned = sc.phase2 === 'turn', words = ['무', '궁', '화', ' 꽃', '이', ' 피', '었', '습', '니', '다'], shown = Math.floor(songPos(sc.plan, sc.pt) * words.length); // 실제로 불린 만큼 글자 표시
        // 술래 소녀: 노래하는 동안은 뒷모습(살랑살랑), 돌아보는 순간은 돌아본 모습(톡 튀어나옴)
        { const pop = turned ? 1 + 0.12 * Math.max(0, 1 - sc.pt * 5) : 1, wob = turned ? 0 : Math.sin(t * 3) * 0.03 + (sc.fakeT > 0 ? Math.sin(t * 40) * 0.05 : 0);
          g.save(); g.shadowColor = turned ? 'rgba(255,60,60,.8)' : 'rgba(0,0,0,.3)'; g.shadowBlur = turned ? 40 : 14; sprite(g, turned ? 'moogoong_turn' : 'moogoong_back', W / 2, 575, 470 * pop, { rot: wob }); g.restore(); }
        shadowText(g, turned ? '얼음!' : words.slice(0, shown).join(''), W / 2, 245, turned ? 96 : 72, turned ? '#ff8a8a' : '#ffe066');
        rr(g, 260, 880, W - 520, 40, 20); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); rr(g, 260, 880, (W - 520) * clamp(sc.prog / S.goal, 0, 1), 40, 20); g.fillStyle = '#51cf66'; g.fill();
        sprite(g, 'friend_8', 260 + (W - 520) * clamp(sc.prog / S.goal, 0, 1), 880, 120);
        const over = turned ? Math.max(sc.en / (sc.stop || 1), input.mode === 'camera' ? Math.max(sc.pk / (sc.stopPk || 1), drift(sc) / (sc.driftMax || 1)) : 0) : sc.en / (sc.walk || 1), k = clamp(over / 1.6, 0, 1); // 얼음 땐 세 기준 중 가장 아슬아슬한 것 text(g, '내 움직임', 330, 990, 28, '#fff', 'left'); rr(g, 470, 972, 460, 24, 12); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); rr(g, 470, 972, 460 * k, 24, 12); g.fillStyle = turned ? (over > 1 ? '#ff6b6b' : '#8ce99a') : (over > 1 || (sc.stepFx || 0) > 0 ? '#51cf66' : '#ffd43b'); g.fill(); if (sc.stepFx > 0) sc.stepFx -= 1 / 60;
        text(g, turned ? '움직이지 마요!' : quiet ? '팔을 흔들어요!' : '제자리 걸음!', W / 2, 835, 60, turned ? '#ff8a8a' : '#8ce99a', 'center');
      }
      banner(g, sc, S);
    },
  }));
  return gameShell(app, cfg);
}

// ═════════════ 3. 소 피하기 (달려오는 소 / 허들 / 리본) ═════════════
const RUN = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, n: 20 + i, arrive: Math.max(0.95, 2.4 - i * 0.075), gap: Math.max(0.55, 1.3 - i * 0.04),
  pool: i < 4 ? ['ball'] : i < 8 ? ['ball', 'ball', 'star'] : i < 12 ? ['ball', 'star', 'hurdle'] : i < 16 ? ['ball', 'star', 'hurdle', 'banner'] : ['ball', 'double', 'star', 'hurdle', 'banner'],
  title: TITLES(['달려오는 소', '조금 더 빨리', '별도 모아요', '별을 모아요', '울타리를 넘어요', '울타리 점프'], '달리기 도전')(i),
  rule: i < 4 ? '몸을 왼쪽·오른쪽으로 움직여 소를 피해요' : i < 12 ? '소는 피하고 별을 모아요! 울타리는 점프!' : '울타리는 점프, 리본은 숙이기, 소는 옆으로!',
}));
RUN.forEach((s, i) => { s.rule = i < 4 ? '몸을 옮겨 소를 피하세요' : i < 8 ? '소는 피하고 별을 모으세요' : i < 12 ? '소는 피하고 울타리는 점프하세요' : '울타리는 점프, 리본은 숙이고, 소는 피하세요'; });
const LANE = 520;
export function createRunScene(app) {
  const beginStage = (sc) => { sc.S = RUN[sc.stage]; sc.b = { mode: 'intro', t: 2.8 }; sc.obs = []; sc.spawned = 0; sc.spT = 1.0; sc.lane = 0; sc.lx = 0; sc.air = 0; sc.duck = 0; sc.passed = 0; sc.cal = null; sc.sx = null; sc.sy = null; };
  const cfg = withBody(mcfg({
    board: 'run', hero: 'chr_run', heroH: 380, title: '소 피하기', titleIcon: 'chr_run', unit: '피하기',
    rules: [['피하기', '몸을 옮겨 소를 피하세요'], ['점프', '울타리는 점프하세요']],
    init(sc) { initCommon(sc, RUN.length); beginStage(sc); },
    step(sc, dt) {
      if (sc.b.mode === 'intro') calibrate(sc, dt);
      const m = me(), c = calOf(sc);
      if (m.ok) { sc.sx = sc.sx === null ? m.x : sc.sx + (m.x - sc.sx) * Math.min(1, dt * 12); sc.sy = sc.sy === null ? m.y : sc.sy + (m.y - sc.sy) * Math.min(1, dt * 12);
        const dx = sc.sx - c.x, th = 105, was = sc.lane; sc.lane = dx < -th + (was === -1 ? 35 : 0) ? -1 : dx > th - (was === 1 ? 35 : 0) ? 1 : 0;
        const dy = sc.sy - c.y; if (dy < -(m.mouse ? 160 : 48)) sc.air = 0.45; else if (dy > (m.mouse ? 160 : 68)) sc.duck = 0.45; }
      sc.air = Math.max(0, sc.air - dt); sc.duck = Math.max(0, sc.duck - dt); sc.lx += (sc.lane - sc.lx) * Math.min(1, dt * 14);
      if (stageStep(sc, dt, beginStage, '대단해요! 소 피하기를 모두 클리어')) return;
      const S = sc.S; sc.spT -= dt;
      if (sc.spawned < S.n && sc.spT <= 0) { sc.spT = S.gap * rand(0.85, 1.15); sc.spawned++; const kind = S.pool[randInt(0, S.pool.length - 1)]; sc.obs.push({ kind, lane: randInt(-1, 1), p: 0, done: false, open: kind === 'double' ? randInt(-1, 1) : null });
        if ((kind === 'ball' || kind === 'double') && sc.mooT <= 0) { playSample('sfx_cow_moo', 0.75, rand(0.9, 1.1)); sc.mooT = 2.6; } } // 소가 달려오면 '음메' (울음끼리 겹치지 않게 2.6초에 한 번까지)
      sc.mooT = (sc.mooT || 0) - dt;
      for (const o of sc.obs) {
        o.p += dt / S.arrive;
        if (!o.done && o.p >= 0.92) {
          o.done = true; sc.passed++;
          const pxl = W / 2 + sc.lx * LANE;
          if (o.kind === 'ball') { if (sc.lane === o.lane) { loseHeart(sc, '소에 부딪혔어요!'); burst(pxl, 930, '#ff9f43', 24, 600); } else sc.score += 5; }
          else if (o.kind === 'double') { if (sc.lane !== o.open) { loseHeart(sc, '막힌 길이에요! 열린 길로!'); burst(pxl, 930, '#ff9f43', 24, 600); } else sc.score += 8; }
          else if (o.kind === 'star') { if (sc.lane === o.lane) { sc.score += 15; sc.combo++; sfx.pop(); floatText(pxl, 820, '+15', '#ffe066'); burst(pxl, 880, '#ffd84a', 16, 500); } }
          else if (o.kind === 'hurdle') { if (sc.air > 0) { sc.score += 10; sfx.good(); } else loseHeart(sc, '울타리에 걸렸어요! 점프해요'); }
          else if (o.kind === 'banner') { if (sc.duck > 0) { sc.score += 10; sfx.good(); } else loseHeart(sc, '리본에 닿았어요! 숙여요'); }
        }
      }
      sc.obs = sc.obs.filter(o => o.p < 1.12);
      if (sc.spawned >= S.n && !sc.obs.length) stageClear(sc);
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '남은 장애물 ' + Math.max(0, S.n - sc.passed)); flashRed(g, sc);
      const hy = 330, bot = 1040; g.save(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 6; g.setLineDash([30, 24]); g.lineDashOffset = -t * 120; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 + s * 53, hy); g.lineTo(W / 2 + s * 290, bot); g.stroke(); } g.setLineDash([]); g.restore();
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        const proj = (o) => { const p = o.p, y = hy + (bot - hy) * p * p, sc2 = 0.18 + 0.82 * p; return { y, s: sc2, x: (l) => W / 2 + l * LANE * (0.2 + 0.8 * p) }; };
        for (const o of [...sc.obs].sort((a, b) => a.p - b.p)) {
          const q = proj(o), x = q.x(o.lane), y = q.y, s = q.s; g.save();
          if (o.kind === 'ball') { const hh = 340 * s, bob = Math.abs(Math.sin(t * 9 + o.lane * 2)) * 22 * s; g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(x, y + 4 * s, 110 * s, 22 * s, 0, 0, 7); g.fill(); sprite(g, 'obj_cow', x, y - hh * 0.5 + 10 * s - bob, hh); } // 달려오는 소
          else if (o.kind === 'star') { g.translate(x, y - 40 * s); g.shadowColor = '#ffd43b'; g.shadowBlur = 30; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = (k % 2 ? 34 : 76) * s; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = '#ffd43b'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff3a0'; g.stroke(); }
          else if (o.kind === 'hurdle') { const im = img('obj_fence'); let h0 = 200 * s; if (im) { const w0 = LANE * 2.3 * (0.2 + 0.8 * o.p); h0 = w0 * im.naturalHeight / im.naturalWidth; g.drawImage(im, W / 2 - w0 / 2, y - h0 + 24 * s, w0, h0); } if (o.p > 0.45) shadowText(g, '점프!', W / 2, y + 70 * s, 60 * Math.max(0.6, s), '#ffe066'); } // 넘어야 할 울타리
          else if (o.kind === 'banner') { const half = LANE * 1.6 * (0.2 + 0.8 * o.p); g.fillStyle = '#f06595'; rr(g, W / 2 - half, y - 330 * s, half * 2, 60 * s, 14); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; for (let k = 0; k < 8; k++) g.fillRect(W / 2 - half + k * half / 4, y - 330 * s, 20 * s, 60 * s); if (o.p > 0.45) shadowText(g, '숙여요!', W / 2, y - 360 * s, 60 * Math.max(0.6, s), '#ffe066'); }
          else if (o.kind === 'double') { for (const l of [-1, 0, 1]) if (l !== o.open) { const hh = 340 * s; sprite(g, 'obj_cow', q.x(l), y - hh * 0.5 + 10 * s, hh); } } // 두 칸이 소로 막힘
          g.restore();
        }
        const px = W / 2 + sc.lx * LANE, jump = sc.air > 0 ? 130 * Math.sin(clamp(sc.air / 0.45, 0, 1) * Math.PI) : 0, sq = sc.duck > 0 ? 0.62 : 1;
        g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.beginPath(); g.ellipse(px, 1000, 90, 22, 0, 0, 7); g.fillStyle = 'rgba(0,0,0,.3)'; g.fill(); g.restore();
        { const who = sc.air > 0 ? 'chr_run_jump' : sc.duck > 0 ? 'chr_run_duck' : 'chr_run', im = img(who), hh = im ? im.naturalHeight * 1.75 : 300; sprite(g, who, px, 990 - hh / 2 - jump, hh); } // 평소·점프·숙이기 그림
        if (!me().ok) text(g, '몸이 보이도록 서 주세요', W / 2, 270, 40, '#ffe066', 'center');
      }
      banner(g, sc, S);
    },
  }));
  return gameShell(app, cfg);
}

// ═════════════ 4. 벽 통과하기 ═════════════
const vis = (...idx) => !!pose.lm && idx.every(i => pose.lm[i] && (pose.lm[i].visibility ?? 1) > 0.35); // 예전 0.5 → 0.35: 팔을 쭉 뻗으면 손목 신뢰도가 떨어지는 경우가 많음
function armOut(a, wi, ei, si, sw) { // 한쪽 팔이 옆으로 벌어졌는지. 손목이 보이면 손목으로, 안 보이면 팔꿈치로
  const use = vis(wi) ? wi : (vis(ei) ? ei : -1); if (use < 0) return false;
  const need = use === wi ? 1.0 : 0.65; // 어깨에서 옆으로 어깨너비의 1.0배(팔꿈치면 0.65배) 이상, 위아래로는 0.9배 이내
  return Math.abs(a[use].x - a[si].x) > need * sw && Math.abs(a[use].y - a[si].y) < 0.9 * sw;
}
function armsOut(a, sw) { return vis(11, 12) && armOut(a, 15, 13, 11, sw) && armOut(a, 16, 14, 12, sw); }
export function armsOutNow() { const a = pose.lm; if (!a || !vis(11, 12)) return false; return armsOut(a, Math.max(0.05, Math.hypot(a[11].x - a[12].x, a[11].y - a[12].y))); } // 인식 테스트 화면용
const POSES = {
  T: { name: '양팔 벌리기', test: (a, sw) => armsOut(a, sw), draw: (g) => { g.moveTo(-60, -20); g.lineTo(60, -20); } },
  Y: { name: '만세!', test: (a, sw) => vis(11, 12, 15, 16) && a[15].y < a[11].y - 0.9 * sw && a[16].y < a[12].y - 0.9 * sw, draw: (g) => { g.moveTo(-55, -90); g.lineTo(-18, -20); g.lineTo(18, -20); g.lineTo(55, -90); } },
  RUP: { name: '오른팔만 번쩍', test: (a, sw, tl) => vis(11, 12, 15, 16) && a[16].y < a[12].y - 0.8 * sw && a[15].y > a[11].y + 0.2 * sw, draw: (g) => { g.moveTo(18, -20); g.lineTo(55, -90); } },
  LUP: { name: '왼팔만 번쩍', test: (a, sw, tl) => vis(11, 12, 15, 16) && a[15].y < a[11].y - 0.8 * sw && a[16].y > a[12].y + 0.2 * sw, draw: (g) => { g.moveTo(-18, -20); g.lineTo(-55, -90); } },
  SQ: { name: '웅크리기', test: (a, sw, tl) => vis(23, 24, 25, 26, 11, 12) && ((a[25].y + a[26].y) / 2 - (a[23].y + a[24].y) / 2) / tl < 0.75, draw: () => { } },
  ONE: { name: '한 발 서기', test: (a, sw, tl) => vis(27, 28) && Math.abs(a[27].y - a[28].y) > 0.28 * tl, draw: () => { } },
  STAR: { name: '별 모양 (팔다리 벌리기)', test: (a, sw, tl) => armsOut(a, sw) && vis(27, 28) && Math.abs(a[27].x - a[28].x) > 1.7 * sw, draw: (g) => { g.moveTo(-60, -20); g.lineTo(60, -20); } },
  LEAN_L: { name: '왼쪽으로 기울이기', test: (a, sw, tl, ctx) => ctx.dx < -ctx.th, draw: () => { } },
  LEAN_R: { name: '오른쪽으로 기울이기', test: (a, sw, tl, ctx) => ctx.dx > ctx.th, draw: () => { } },
};
const WALL = Array.from({ length: 20 }, (_, i) => {
  const base = i < 3 ? ['T', 'Y'] : i < 6 ? ['T', 'Y', 'RUP', 'LUP'] : i < 9 ? ['T', 'Y', 'RUP', 'LUP', 'SQ', 'LEAN_L', 'LEAN_R'] : ['T', 'Y', 'RUP', 'LUP', 'SQ', 'LEAN_L', 'LEAN_R', 'ONE', 'STAR'];
  return { no: i + 1, n: 6 + Math.floor(i / 2), t: Math.max(2.2, 5.2 - i * 0.15), pool: base, combo: i >= 12 ? Math.min(0.8, 0.3 + (i - 12) * 0.06) : 0,
    title: TITLES(['구멍을 통과해요', '조금 더 빨리', '새 자세가 나와요'], '구멍 벽 도전')(i), rule: i < 12 ? '벽의 구멍 모양대로 자세를 취해요!' : '두 가지 자세를 한꺼번에! 벽이 빨리 와요' };
});
WALL.forEach(s => { s.rule = s.combo > 0 ? '두 가지 자세를 함께 취하세요' : '벽의 모양대로 자세를 취하세요'; });
const COMBOS = [['T', 'LEAN_L'], ['T', 'LEAN_R'], ['Y', 'LEAN_L'], ['Y', 'LEAN_R'], ['SQ', 'T'], ['ONE', 'T'], ['ONE', 'Y']];
export function createWallScene(app, quiet = false) { // quiet: 층간소음 모드 — 기울이기를 옆걸음이 아니라 상체 기울기로 판정
  const newWall = (sc) => { const S = sc.S, combo = Math.random() < S.combo; const keys = combo ? COMBOS[randInt(0, COMBOS.length - 1)] : [S.pool[randInt(0, S.pool.length - 1)]]; sc.wall = { keys, age: 0, hold: 0, ok: false, res: 0 }; };
  const beginStage = (sc) => { sc.S = WALL[sc.stage]; sc.b = { mode: 'intro', t: 3.0 }; sc.idx = 0; sc.cal = null; sc.wall = null; sc.demoT = 0; };
  const matches = (sc, keys) => {
    const m = me(); if (input.mode === 'mouse') return input.hands.some(h => h.grab) || sc.demoHold; // 마우스 체험: 버튼을 누르고 있으면 자세를 취한 것으로 침
    const a = pose.lm; if (!a || !vis(11, 12)) return false;
    const sw = Math.max(0.05, Math.hypot(a[11].x - a[12].x, a[11].y - a[12].y)), tl = vis(23, 24) ? Math.max(0.1, Math.hypot((a[11].x + a[12].x) / 2 - (a[23].x + a[24].x) / 2, (a[11].y + a[12].y) / 2 - (a[23].y + a[24].y) / 2)) : sw * 1.4; // 엉덩이가 안 보이면 어깨너비로 대신 어림
    const c = calOf(sc);
    let ctx = { dx: m.ok ? m.x - c.x : 0, th: 115 };
    if (quiet) { // 어깨 중심이 엉덩이 중심보다 얼마나 옆으로 나갔는지 (화면은 거울이라 x를 뒤집음). 약 14도 이상 기울이면 인정
      if (!vis(23, 24)) ctx = { dx: 0, th: 1 };
      else { const smx = (a[11].x + a[12].x) / 2, hmx = (a[23].x + a[24].x) / 2; ctx = { dx: (hmx - smx) * W / (tl * H), th: 0.25 }; }
    }
    return keys.every(k => POSES[k].test(a, sw, tl, ctx));
  };
  const cfg = withBody(mcfg({
    board: quiet ? 'wallquiet' : 'wall', hero: 'chr_wall', heroH: 380, title: '벽 통과하기', titleIcon: 'chr_wall', unit: '벽',
    rules: quiet ? [['자세', '벽의 모양대로 자세를 취하세요'], ['기울이기', '발은 그대로, 상체만 옆으로']] : [['자세', '벽의 모양대로 자세를 취하세요'], ['유지', '잠깐 유지하면 통과']],
    init(sc) { initCommon(sc, WALL.length); beginStage(sc); },
    step(sc, dt) {
      if (sc.b.mode === 'intro') calibrate(sc, dt);
      if (stageStep(sc, dt, beginStage, '대단해요! 벽 통과하기를 모두 클리어')) return;
      const S = sc.S; if (!sc.wall) newWall(sc); const w = sc.wall;
      if (w.res > 0) { w.res -= dt; if (w.res <= 0) { sc.idx++; if (sc.idx >= S.n) stageClear(sc); else newWall(sc); } return; }
      w.age += dt; const ok = matches(sc, w.keys); w.hold = ok ? w.hold + dt : Math.max(0, w.hold - dt * 2);
      if (w.hold >= 0.4) { w.ok = true; w.res = 0.9; sc.score += 15 + Math.round(clamp(1 - w.age / S.t, 0, 1) * 15); sc.combo++; sfx.good(); burst(W / 2, 600, '#8ce99a', 40, 800); }
      else if (w.age >= S.t) { w.ok = false; w.res = 0.9; loseHeart(sc, '벽에 부딪혔어요!'); }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '벽 ' + Math.min(sc.idx + 1, S.n) + ' / ' + S.n); flashRed(g, sc);
      if ((sc.b.mode === 'fight' || sc.b.mode === 'clear') && sc.wall) {
        const w = sc.wall, p = clamp(w.age / S.t, 0, 1), s = 0.35 + 0.65 * p * p, cx = W / 2, cy = 640, bw = 1000 * s, bh = 760 * s;
        g.save(); g.translate(cx, cy); rr(g, -bw / 2, -bh / 2, bw, bh, 40 * s); g.fillStyle = w.res > 0 ? (w.ok ? '#2f9e44' : '#c92a2a') : '#7b5ea7'; g.fill(); g.lineWidth = 10 * s; g.strokeStyle = '#fff'; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 6; i++) g.fillRect(-bw / 2, -bh / 2 + i * bh / 6, bw, 6);
        shadowText(g, w.keys.map(k => POSES[k].name).join(' + '), 0, -bh / 2 + 110 * s, 78 * s, '#fff');
        g.strokeStyle = 'rgba(10,15,40,.95)'; g.fillStyle = 'rgba(10,15,40,.95)'; g.lineWidth = 34 * s; g.lineCap = 'round'; g.lineJoin = 'round'; g.scale(s * 1.8, s * 1.8); g.translate(0, 40);
        g.beginPath(); g.arc(0, -110, 26, 0, 7); g.fill(); g.beginPath(); g.moveTo(0, -80); g.lineTo(0, 30); g.moveTo(0, 30); g.lineTo(-24, 100); g.moveTo(0, 30); g.lineTo(24, 100);
        w.keys.forEach(k => POSES[k].draw(g)); if (w.keys.includes('LEAN_L')) { g.moveTo(-40, -40); g.lineTo(-110, -40); } if (w.keys.includes('LEAN_R')) { g.moveTo(40, -40); g.lineTo(110, -40); } if (w.keys.includes('SQ')) { g.moveTo(-40, 100); g.lineTo(40, 100); } if (w.keys.includes('ONE')) { g.moveTo(24, 100); g.lineTo(60, 60); }
        g.stroke(); g.restore();
        const k = clamp(w.hold / 0.4, 0, 1); rr(g, W / 2 - 300, 1000, 600, 20, 10); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); rr(g, W / 2 - 300, 1000, 600 * k, 20, 10); g.fillStyle = '#51cf66'; g.fill();
        const tl = clamp(1 - w.age / S.t, 0, 1); rr(g, W / 2 - 500, 200, 1000, 12, 6); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); rr(g, W / 2 - 500, 200, 1000 * tl, 12, 6); g.fillStyle = tl < 0.3 ? '#ff6b6b' : '#ffd43b'; g.fill();
      }
      banner(g, sc, S);
    },
  }));
  const sc = gameShell(app, cfg); // 마우스 체험에서 '자세 취하기' 대신 버튼을 눌러 유지
  return sc;
}

// ═════════════ 5. 벽돌깨기 벽돌깨기 ═════════════
const PADDLE = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, rows: Math.min(7, 2 + Math.floor(i / 3)), cols: 10, pw: Math.max(150, 380 - i * 12), speed: 560 + i * 38, hard: i >= 8 ? Math.min(0.5, (i - 7) * 0.05) : 0,
  title: TITLES(['벽돌을 깨요', '조금 더 빨리', '벽돌이 많아져요', '단단한 벽돌'], '벽돌깨기')(i), rule: '몸을 좌우로 움직여 공을 받아 올려요',
}));
PADDLE.forEach(s => { s.rule = '허리를 움직여 공을 받으세요'; });
export function createPaddleScene(app, quiet = false) { // quiet: 층간소음 모드 — 허리 대신 두 손의 위치로 받침을 움직임 (옆걸음 없이)
  const BX0 = 260, BW = 140, BH = 54, BY0 = 280;
  const beginStage = (sc) => {
    const S = sc.S = quiet ? { ...PADDLE[sc.stage], rule: '두 손을 옮겨 공을 받으세요' } : PADDLE[sc.stage]; sc.b = { mode: 'intro', t: 2.8 }; sc.cal = null; sc.px = W / 2; sc.bricks = [];
    for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) sc.bricks.push({ x: BX0 + c * BW, y: BY0 + r * (BH + 8), hp: Math.random() < S.hard ? 2 : 1, col: ['#ff6b6b', '#ff922b', '#ffd43b', '#51cf66', '#4dabf7', '#b57bff', '#f06595'][r % 7] });
    sc.ball = { x: W / 2, y: 900, vx: 0, vy: 0, held: true, hold: 1.0 };
  };
  const cfg = withBody(mcfg({
    board: quiet ? 'paddlequiet' : 'paddle', hero: 'chr_paddle', heroH: 380, title: '벽돌깨기', titleIcon: 'chr_paddle', unit: '벽돌',
    rules: quiet ? [['움직이기', '두 손을 좌우로 옮기세요 (발은 그대로)'], ['받기', '공을 받아 벽돌을 깨세요']] : [['움직이기', '허리를 좌우로 움직이세요'], ['받기', '공을 받아 벽돌을 깨세요']],
    init(sc) { initCommon(sc, PADDLE.length); beginStage(sc); },
    step(sc, dt) {
      if (sc.b.mode === 'intro') calibrate(sc, dt, () => waist() || me());
      const m = quiet ? handAim() : waist() || me(); if (m.ok) { const tx = clamp(m.x, (sc.S ? sc.S.pw : 300) / 2 + 20, W - (sc.S ? sc.S.pw : 300) / 2 - 20); sc.px += (tx - sc.px) * Math.min(1, dt * 16); } // 받침대는 허리가 화면에서 있는 가로 위치 바로 아래 (1:1, 늘리지 않음)
      if (stageStep(sc, dt, beginStage, '대단해요! 벽돌깨기를 모두 클리어')) return;
      const S = sc.S, b = sc.ball, py = 985;
      if (b.held) { b.x = sc.px; b.y = py - 40; b.hold -= dt; if (b.hold <= 0) { b.held = false; const a = rand(-0.5, 0.5); b.vx = Math.sin(a) * S.speed; b.vy = -Math.cos(a) * S.speed; } return; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < 30) { b.x = 30; b.vx = Math.abs(b.vx); } if (b.x > W - 30) { b.x = W - 30; b.vx = -Math.abs(b.vx); } if (b.y < 240) { b.y = 240; b.vy = Math.abs(b.vy); }
      if (b.vy > 0 && b.y > py - 40 && b.y < py + 20 && Math.abs(b.x - sc.px) < S.pw / 2 + 28) { const off = clamp((b.x - sc.px) / (S.pw / 2), -1, 1), sp = Math.hypot(b.vx, b.vy) * 1.01, a = off * 1.05; b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; b.y = py - 41; sfx.tick(); }
      for (const br of sc.bricks) { if (br.hp <= 0) continue; if (b.x > br.x - 24 && b.x < br.x + BW - 6 + 24 && b.y > br.y - 24 && b.y < br.y + BH + 24) { br.hp--; if (br.hp <= 0) { sc.score += 5; sc.combo++; sfx.pop(); burst(br.x + BW / 2, br.y + BH / 2, br.col, 10, 400); } else sfx.tick(); const fromSide = Math.abs(b.y - (br.y + BH / 2)) < BH / 2 && (b.x < br.x || b.x > br.x + BW); if (fromSide) b.vx *= -1; else b.vy *= -1; break; } }
      if (b.y > H + 40) { loseHeart(sc, '공을 놓쳤어요!'); if (sc.hearts > 0) { sc.ball = { x: sc.px, y: py - 40, vx: 0, vy: 0, held: true, hold: 1.0 }; } }
      if (!sc.bricks.some(q => q.hp > 0)) stageClear(sc);
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '남은 벽돌 ' + sc.bricks.filter(q => q.hp > 0).length); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        for (const br of sc.bricks) { if (br.hp <= 0) continue; g.save(); rr(g, br.x, br.y, BW - 6, BH, 14); g.fillStyle = br.hp > 1 ? '#868e96' : br.col; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(); if (br.hp > 1) text(g, '2', br.x + BW / 2 - 3, br.y + BH / 2 + 2, 30, '#fff', 'center', 900); g.restore(); }
        rr(g, sc.px - S.pw / 2, 975, S.pw, 34, 17); g.fillStyle = '#4dabf7'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
        const b = sc.ball; g.beginPath(); g.arc(b.x, b.y, 24, 0, 7); g.fillStyle = '#fff'; g.shadowColor = '#ffd43b'; g.shadowBlur = 24; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 5; g.strokeStyle = '#1c4f9c'; g.stroke();
        if (!me().ok) text(g, '몸이 보이도록 서 주세요', W / 2, 220, 40, '#ffe066', 'center');
      }
      banner(g, sc, S);
    },
  }));
  return gameShell(app, cfg);
}
