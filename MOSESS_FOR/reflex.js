// 순발력 게임: 막대 잡기 / 두더지 잡기 / 신호등 반응 (+ 기존 색깔 사냥꾼)
// 모두 10스테이지(점점 어려워짐), 하트 5개, 끝나면 친구를 골라 스코어보드에 기록함.
import { W, H, sprite, rr, text, shadowText, sfx, burst, floatText, rand, randInt, shuffle, clamp } from './core.js';
import { input } from './hand.js';
import { Button, updateButtons, drawButton, pickHint } from './ui.js';
import { hud, banner, stageStep, stageClear, loseHeart, initCommon, handGuard, brainCfg, FRIENDS10 } from './brain.js';
import { gameShell } from './touch.js';

const rcfg = (o) => brainCfg({ backTo: 'reflex', ...o });
const flashRed = (g, sc) => { if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); } };
const handPts = (h) => [[h.x, h.y], ...(h.openX !== undefined ? [[h.openX, h.openY]] : [])];

// ═════════════ 1. 막대 잡기 ═════════════
const CATCH = [
  { n: 3, rounds: 4, g: 1500, warn: 1.0, multi: 1, fake: 0, title: '천천히 떨어져요', rule: '막대가 흔들리다가 떨어져요. 손을 꽉 쥐어 잡아요!' },
  { n: 4, rounds: 4, g: 1800, warn: 0.9, multi: 1, fake: 0, title: '막대 4개', rule: '흔들리는 막대를 잘 보세요' },
  { n: 5, rounds: 5, g: 2200, warn: 0.8, multi: 1, fake: 0, title: '더 빨라져요', rule: '떨어지는 순간 꽉 쥐어요' },
  { n: 5, rounds: 5, g: 2600, warn: 0.7, multi: 1, fake: 0, title: '아주 빨라요', rule: '눈을 크게 뜨고!' },
  { n: 6, rounds: 5, g: 2800, warn: 0.7, multi: 1, fake: 0.25, title: '빨간 막대 조심', rule: '빨간 막대는 잡으면 안 돼요!' },
  { n: 6, rounds: 5, g: 3200, warn: 0.6, multi: 2, fake: 0.25, title: '두 개씩 떨어져요', rule: '두 막대가 함께 떨어져요 (두 손도 OK)' },
  { n: 7, rounds: 6, g: 3600, warn: 0.55, multi: 2, fake: 0.3, title: '막대 7개', rule: '빨간 막대는 그냥 두세요' },
  { n: 7, rounds: 6, g: 4000, warn: 0.5, multi: 2, fake: 0.3, title: '번개처럼', rule: '아주 빨라요!' },
  { n: 8, rounds: 6, g: 4400, warn: 0.45, multi: 2, fake: 0.35, title: '막대 8개', rule: '빨간 막대 조심!' },
  { n: 8, rounds: 7, g: 5000, warn: 0.4, multi: 3, fake: 0.35, title: '마지막 도전', rule: '세 개씩! 가장 빠르게!' },
].map((s, i) => ({ ...s, no: i + 1 }));
for (let j = 0; j < 10; j++) CATCH.push({ no: 11 + j, n: 8, rounds: 8 + (j > 4 ? 1 : 0), g: 5200 + j * 350, warn: Math.max(0.2, 0.38 - j * 0.02), multi: j < 5 ? 3 : 4, fake: 0.35 + j * 0.015,
  title: ['번개 막대', '쾅쾅 막대', '눈 깜짝', '빛의 속도', '네 개가 한꺼번에', '정신 바짝', '아슬아슬', '초고속', '거의 불가능', '전설의 반응속도'][j], rule: '빨간 막대는 그냥 두고, 나머지는 번개처럼!' });
// 흔들리는 시간을 아주 짧게: 처음엔 0.5초, 점점 짧아져 12스테이지부터는 예고 없이 툭 떨어짐 (오래 흔들리면 너무 쉬움)
CATCH.forEach((s, i) => { s.warn = Math.max(0, 0.5 - i * 0.042); s.rounds = Math.ceil((20 + i) / s.multi); }); // 스테이지마다 20개 이상(점점 늘어남)
CATCH.forEach(s => { s.rule = s.fake > 0 ? '빨간 막대는 잡지 마세요' : '떨어지는 막대를 잡으세요'; });
const STICK_COL = ['#ffd43b', '#4dabf7', '#51cf66', '#ff922b', '#da77f2'];
const inStick = (h, s) => handPts(h).some(([px, py]) => Math.abs(px - s.x) < s.w / 2 + 70 && py > s.y - 70 && py < s.y + s.len + 70);
export function createCatchScene(app) {
  const newRound = (sc) => {
    const S = sc.S, n = S.n, x0 = 260, span = 1400;
    sc.sticks = Array.from({ length: n }, (_, i) => ({ i, x: n === 1 ? W / 2 : x0 + span * i / (n - 1), y: 285, vy: 0, state: 'hang', fake: false, len: 360, w: 56, noCatch: {}, col: STICK_COL[i % 5], warnT: 0 }));
    sc.rT = rand(0.4, 1.5); sc.dropped = false; sc.endT = 0;
  };
  const beginStage = (sc) => { sc.S = CATCH[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.round = 0; newRound(sc); };
  const cfg = rcfg({
    board: 'catch', hero: 'chr_catch', heroH: 380, title: '막대 잡기', titleIcon: 'chr_catch', unit: '막대',
    rules: [['잡기', '떨어지는 막대를 잡으세요'], ['주의', '빨간 막대는 잡지 마세요']],
    init(sc) { initCommon(sc, CATCH.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 막대 잡기를 모두 클리어')) return;
      const S = sc.S;
      if (!sc.dropped) {
        sc.rT -= dt;
        if (sc.rT <= 0) {
          const pick = shuffle(sc.sticks.slice()).slice(0, S.multi);
          pick.forEach((s, k) => { s.fake = Math.random() < S.fake; s.state = 'warn'; s.warnT = S.warn + k * 0.12; });
          if (pick.every(s => s.fake)) pick[0].fake = false; // 한 개는 꼭 진짜 막대
          sc.dropped = true;
        }
      }
      // 잡는 방법: 손 인식은 주먹/집기, 전신 모드는 주먹을 쥘 수 없으니 손이 막대에 닿으면 잡은 것. 처음부터 막대 자리에 손이 있던 경우는 한 번 벗어난 뒤에만 잡을 수 있음
      for (const s of sc.sticks) for (const h of input.hands) if (input.bodyMode ? !inStick(h, s) : !h.grab) delete s.noCatch[h.id];
      for (const s of sc.sticks) {
        if (s.state === 'warn') { s.warnT -= dt; if (s.warnT <= 0) { s.state = 'fall'; s.vy = 0; for (const h of input.hands) if (input.bodyMode ? inStick(h, s) : h.grab) s.noCatch[h.id] = true; } } // 미리 쥐고 있던 손은 못 잡음
        else if (s.state === 'fall') {
          s.vy += S.g * dt; s.y += s.vy * dt;
          for (const h of input.hands) {
            if (!(input.bodyMode || h.grab) || s.noCatch[h.id]) continue;
            if (handPts(h).some(([px, py]) => Math.abs(px - s.x) < s.w / 2 + 70 && py > s.y - 70 && py < s.y + s.len + 70)) {
              s.state = 'gone'; burst(s.x, s.y + s.len / 2, s.fake ? '#ff6b6b' : '#ffd84a', 24, 600);
              if (s.fake) loseHeart(sc, '빨간 막대는 잡으면 안 돼요!');
              else { const bonus = Math.round(clamp((s.y - 285) / 700, 0, 1) * 10); sc.score += 10 + bonus; sc.combo++; sfx.good(); floatText(s.x, s.y, '+' + (10 + bonus), '#fff'); }
              break;
            }
          }
          if (s.state === 'fall' && s.y > 1000) { s.state = 'landed'; burst(s.x, 1040, '#ccc', 10, 300); if (!s.fake) loseHeart(sc, '놓쳤어요!'); else sfx.tick(); }
        }
      }
      if (sc.dropped && !sc.endT && sc.sticks.every(s => s.state !== 'warn' && s.state !== 'fall')) sc.endT = 0.9;
      if (sc.endT > 0) { sc.endT -= dt; if (sc.endT <= 0) { sc.round++; if (sc.round >= S.rounds) stageClear(sc); else newRound(sc); } }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '라운드 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        rr(g, 120, 225, W - 240, 24, 12); g.fillStyle = '#6b4a2b'; g.fill(); // 매달린 막대기 걸이
        for (const s of sc.sticks) {
          if (s.state === 'gone' || s.state === 'landed') continue;
          const sh = s.state === 'warn' ? Math.sin(t * 60) * 5 : 0, x = s.x + sh;
          if (s.state !== 'fall') { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; g.beginPath(); g.moveTo(s.x, 249); g.lineTo(x, s.y); g.stroke(); }
          g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
          const col = s.fake ? '#e03131' : s.col, gr = g.createLinearGradient(x - s.w / 2, 0, x + s.w / 2, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, col); gr.addColorStop(1, '#00000055');
          rr(g, x - s.w / 2, s.y, s.w, s.len, 24); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
          for (let k = 1; k < 5; k++) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - s.w / 2 + 8, s.y + k * 62, s.w - 16, 6); }
          if (s.fake) text(g, '✕', x, s.y + s.len / 2, 54, '#fff', 'center', 900);
          if (s.state === 'warn') text(g, '!', x, s.y - 40, 60, '#ffd43b', 'center', 900);
          g.restore();
        }
        if (!sc.dropped) text(g, '손을 펴고 준비!', W / 2, 960, 52, 'rgba(255,255,255,.85)', 'center');
      }
      banner(g, sc, S);
    },
  });
  { const sc = gameShell(app, cfg); sc.auraCursor = true; return sc; } // 손을 오라+잔상으로 표시
}

// ═════════════ 2. 두더지 잡기 ═════════════
const MOLE = [
  [3, 2, 10, 7, 1.8, 1.0, 1, 0], [3, 2, 12, 9, 1.6, 0.9, 1, 0], [3, 2, 14, 10, 1.4, 0.8, 2, 0], [3, 3, 14, 11, 1.3, 0.8, 2, 0.15], [3, 3, 16, 12, 1.2, 0.7, 2, 0.2],
  [4, 3, 18, 14, 1.1, 0.65, 3, 0.2], [4, 3, 20, 15, 1.0, 0.6, 3, 0.25], [4, 3, 22, 17, 0.95, 0.55, 3, 0.25], [5, 3, 24, 19, 0.9, 0.5, 4, 0.3], [5, 3, 28, 22, 0.8, 0.45, 4, 0.3],
].map(([cols, rows, n, need, up, gap, conc, enemy], i) => ({ cols, rows, n, need, up, gap, conc, enemy, no: i + 1,
  title: ['두더지 시작', '조금 더 빨리', '두 마리씩', '나쁜 친구 등장', '조심조심', '구멍이 12개', '더 빨라요', '빠르게 빠르게', '구멍이 15개', '마지막 도전'][i],
  rule: i < 3 ? '올라온 친구를 손으로 톡! 터치해요' : '나쁜 친구(거미)는 만지면 안 돼요!' }));
for (let j = 0; j < 10; j++) { const n = 30 + j * 2; MOLE.push({ cols: 5, rows: 3, n, need: Math.ceil(n * 0.82), up: Math.max(0.38, 0.75 - j * 0.04), gap: Math.max(0.2, 0.42 - j * 0.02), conc: j > 4 ? 6 : 5, enemy: 0.3 + j * 0.015, no: 11 + j,
  title: ['두더지 폭풍', '정신없어요', '더 빨리 더 많이', '거미가 가득', '번개 두더지', '눈이 핑핑', '손이 바빠요', '초고속 두더지', '거의 불가능', '두더지 왕'][j], rule: '거미는 만지지 말고, 친구만 재빨리!' }); }
MOLE.forEach((s, i) => { s.rule = s.enemy > 0 ? '친구를 터치하세요! 거미는 안 돼요' : '올라온 친구를 터치하세요'; s.n = 24 + Math.round(i * 1.6); s.need = Math.ceil(s.n * (0.7 + i * 0.006)); }); // 스테이지마다 24마리 이상
export function createMoleScene(app) {
  const beginStage = (sc) => {
    const S = sc.S = MOLE[sc.stage], ax = 220, aw = 1480, ay = 340, ah = 660, cw = aw / S.cols, ch = ah / S.rows;
    sc.holes = []; for (let j = 0; j < S.rows; j++) for (let i = 0; i < S.cols; i++) sc.holes.push({ x: ax + (i + 0.5) * cw, y: ay + (j + 0.5) * ch + 70, s: Math.min(240, ch * 0.95, cw * 0.8), m: null });
    sc.b = { mode: 'intro', t: 2.4 }; sc.spawned = 0; sc.hits = 0; sc.spT = 0.8;
  };
  const cfg = rcfg({
    board: 'mole', hero: 'chr_mole', heroH: 380, title: '두더지 잡기', titleIcon: 'chr_mole', unit: '두더지',
    rules: [['터치', '올라온 친구를 터치하세요'], ['주의', '거미는 터치하지 마세요']],
    init(sc) { initCommon(sc, MOLE.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 두더지 잡기를 모두 클리어')) return;
      const S = sc.S, active = sc.holes.filter(h => h.m).length;
      sc.spT -= dt;
      if (sc.spawned < S.n && active < S.conc && sc.spT <= 0) {
        const free = sc.holes.filter(h => !h.m); const hole = free[randInt(0, free.length - 1)];
        const enemy = Math.random() < S.enemy; hole.m = { t: 0, dur: S.up, enemy, face: enemy ? 'mon_spider_idle' : FRIENDS10[randInt(0, 9)], hit: false };
        sc.spawned++; sc.spT = S.gap * rand(0.7, 1.3);
      }
      for (const hole of sc.holes) {
        const m = hole.m; if (!m) continue; m.t += dt;
        const up = m.hit ? 0 : clamp(Math.min(m.t / 0.22, (m.dur - m.t) / 0.22), 0, 1); m.up = up;
        if (!m.hit && up > 0.55) for (const h of input.hands) {
          if (handPts(h).some(([px, py]) => Math.hypot(px - hole.x, py - (hole.y - hole.s * 0.4)) < hole.s * 0.55)) {
            m.hit = true; m.t = Math.max(m.t, m.dur - 0.25);
            if (m.enemy) loseHeart(sc, '거미는 만지면 안 돼요!');
            else { sc.hits++; sc.score += 10; sc.combo++; sfx.pop(); burst(hole.x, hole.y - hole.s * 0.4, '#ffd84a', 18, 500); floatText(hole.x, hole.y - hole.s * 0.8, '+10', '#fff'); }
            break;
          }
        }
        if (m.t >= m.dur) hole.m = null;
      }
      if (sc.spawned >= S.n && !sc.holes.some(h => h.m)) {
        if (sc.hits >= S.need) stageClear(sc, (sc.hits - S.need) * 5);
        else { loseHeart(sc, '조금 모자라요! 다시 해요 (' + sc.hits + '/' + S.need + ')'); if (sc.hearts > 0) beginStage(sc); }
      }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '잡은 친구 ' + sc.hits + ' / ' + S.need); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') for (const hole of sc.holes) {
        const s = hole.s, m = hole.m;
        g.fillStyle = 'rgba(30,18,10,.85)'; g.beginPath(); g.ellipse(hole.x, hole.y, s * 0.5, s * 0.17, 0, 0, 7); g.fill();
        if (m && (m.up || 0) > 0) { g.save(); g.beginPath(); g.rect(hole.x - s, hole.y - s * 1.6, s * 2, s * 1.6); g.clip();
          sprite(g, m.face, hole.x, hole.y - s * 0.55 + (1 - m.up) * s * 0.9, s * (m.enemy ? 0.85 : 1.05)); g.restore(); }
        g.fillStyle = '#7b4f2a'; g.beginPath(); g.ellipse(hole.x, hole.y + 6, s * 0.52, s * 0.15, 0, 0, Math.PI); g.fill(); g.lineWidth = 6; g.strokeStyle = '#a8703a'; g.stroke();
      }
      banner(g, sc, S);
    },
  });
  { const sc = gameShell(app, cfg); sc.auraCursor = true; return sc; } // 손을 오라+잔상으로 표시
}

// ═════════════ 3. 신호등 반응 ═════════════
// 가운데에 서서 준비 → 아무 데나 빨간 신호등이 뜸 → 초록불이 켜질 때까지 기다림(그 전에 움직이면 반칙!) → 초록불이 켜지면 빨리 손으로 터치 → 터치 속도(ms)를 잼
const SIG = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, rounds: 5 + Math.floor(i / 3), limit: Math.max(0.9, 2.4 - i * 0.08),   // 초록불이 켜진 뒤 터치해야 하는 시간(초)
  reach: Math.min(1, 0.35 + i * 0.035),                                               // 신호등이 얼마나 멀리 뜨는지 (0~1)
  decoy: i < 4 ? 0 : Math.min(0.5, 0.1 + (i - 4) * 0.03),                            // 노란불로 속이는 확률
  title: ['초록불을 기다려요', '조금 더 빨리', '더 멀리 떠요', '노란불은 가짜!'][i] || '반응 속도 도전 ' + (i + 1),
  rule: i < 4 ? '초록불 전에는 움직이지 마세요!' : '초록불 전에는 움직이지 마세요! 노란불은 가짜예요',
}));
export function createSignalScene(app) {
  const nearLamp = (l) => input.hands.some(h => handPts(h).some(([px, py]) => Math.hypot(px - l.x, py - l.y) < 150));
  // 가운데 서 있는지: 전신 모드는 몸(어깨 중심)이 화면 가운데 근처, 마우스 체험은 항상 통과
  const centered = () => { if (input.mode === 'mouse' || !input.bodyMode) return true; const b = input.body; return !!(b && b.ok && Math.abs(b.x - W / 2) < 230); };
  const newRound = (sc) => { sc.state = 'center'; sc.cT = 0; sc.lamp = null; sc.msg = ''; sc.rs = 0; };
  const pickLamp = (sc) => { // 신호등을 아무 데나 (손이 있는 곳에서 충분히 떨어진 곳)
    const R = 380 + sc.S.reach * 700, hands = input.hands.map(h => [h.x, h.y]); let x, y, k = 0;
    do { const ang = rand(0, Math.PI * 2), d = rand(R * 0.55, R); x = clamp(W / 2 + Math.cos(ang) * d * 1.3, 240, W - 240); y = clamp(620 + Math.sin(ang) * d * 0.55, 420, 830); k++; } while (k < 40 && hands.some(([hx, hy]) => Math.hypot(hx - x, hy - y) < 380));
    sc.lamp = { x, y, color: 'red' };
  };
  const beginStage = (sc) => { sc.S = SIG[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.round = 0; newRound(sc); };
  const fail = (sc, msg) => { sc.state = 'result'; sc.rs = 1.0; sc.msg = msg; sc.msgOk = false; if (sc.lamp) sc.lamp.color = sc.lamp.color === 'green' ? 'green' : 'red'; loseHeart(sc, msg); };
  const cfg = rcfg({
    board: 'signal', hero: 'chr_signal', heroH: 380, title: '신호등 반응', titleIcon: 'chr_signal', unit: '반응',
    rules: [['준비', '화면 가운데에 서세요'], ['기다리기', '초록불 전에는 움직이면 안 돼요'], ['터치', '초록불이 켜지면 빨리 손으로 터치!']],
    init(sc) { initCommon(sc, SIG.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 신호등 반응을 모두 클리어')) return;
      const S = sc.S;
      if (sc.state === 'center') { // 가운데 서 있는 게 확인되면 0.8초 뒤 시작
        sc.cT = centered() ? sc.cT + dt : 0;
        if (sc.cT >= 0.8) { pickLamp(sc); sc.state = 'wait'; sc.wAge = 0; sc.wT = rand(1.8, 4.2); sc.base = null; sc.decoyAt = Math.random() < S.decoy ? rand(0.9, Math.max(1.0, sc.wT - 0.9)) : -1; sfx.tick(); }
        return;
      }
      if (sc.state === 'wait') {
        sc.wAge += dt; sc.wT -= dt;
        if (!sc.base && sc.wAge > 0.5) sc.base = { hands: input.hands.map(h => ({ id: h.id, x: h.x, y: h.y })), bx: input.body && input.body.ok ? input.body.x : null }; // 자세가 잡힌 뒤의 위치를 기준으로
        if (sc.base) {
          const moved = sc.base.hands.some(b => { const h = input.hands.find(q => q.id === b.id); return h && Math.hypot(h.x - b.x, h.y - b.y) > 190; })
            || (sc.base.bx !== null && input.body && input.body.ok && Math.abs(input.body.x - sc.base.bx) > 170) || nearLamp(sc.lamp);
          if (moved) { fail(sc, '너무 일찍 움직였어요! 초록불을 기다려요'); return; }
        }
        sc.lamp.color = sc.decoyAt >= 0 && sc.wAge > sc.decoyAt && sc.wAge < sc.decoyAt + 0.5 ? 'yellow' : 'red'; // 노란불로 속이기
        if (sc.wT <= 0) { sc.state = 'go'; sc.gT = 0; sc.lamp.color = 'green'; sfx.tick(); sfx.pop(); }
      } else if (sc.state === 'go') {
        sc.gT += dt;
        if (nearLamp(sc.lamp)) {
          const ms = Math.round(sc.gT * 1000), pts = Math.round(10 + clamp((S.limit - sc.gT) / S.limit, 0, 1) * 30), tag = ms < 350 ? '번개!' : ms < 600 ? '빨라요!' : '좋아요';
          sc.score += pts; sc.combo++; sfx.good(); burst(sc.lamp.x, sc.lamp.y, '#8ce99a', 30, 600); sc.msg = ms + 'ms  ' + tag + '  +' + pts; sc.msgOk = true; sc.state = 'result'; sc.rs = 1.0; sc.lastMs = ms;
        } else if (sc.gT > S.limit) fail(sc, '너무 늦었어요!');
      } else if (sc.state === 'result') {
        sc.rs -= dt;
        if (sc.rs <= 0) { if (sc.hearts <= 0) return; sc.round++; if (sc.round >= S.rounds) stageClear(sc); else newRound(sc); }
      }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '신호 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        if (sc.state === 'center') { // 가운데 서도록 안내
          const ok = centered(), pulse = 1 + 0.04 * Math.sin(t * 5);
          g.save(); g.setLineDash([26, 18]); g.lineWidth = 8; g.strokeStyle = ok ? '#8ce99a' : '#ffe066'; g.beginPath(); g.ellipse(W / 2, 900, 230 * pulse, 70 * pulse, 0, 0, 7); g.stroke(); g.setLineDash([]); g.restore();
          shadowText(g, ok ? '좋아요! 그대로 서 있어요' : '화면 가운데에 서 주세요', W / 2, 400, 80, ok ? '#8ce99a' : '#ffe066');
          text(g, '신호등이 나타나면 초록불이 켜질 때까지 움직이지 마세요', W / 2, 500, 40, 'rgba(255,255,255,.9)', 'center');
          if (ok && sc.cT > 0) { rr(g, W / 2 - 200, 560, 400, 16, 8); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); rr(g, W / 2 - 200, 560, 400 * clamp(sc.cT / 0.8, 0, 1), 16, 8); g.fillStyle = '#8ce99a'; g.fill(); }
        } else if (sc.lamp) { // 신호등 (빨강·노랑·초록 세 칸, 켜진 칸만 환하게)
          const l = sc.lamp, hw = 100, hh = 230; g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24; g.shadowOffsetY = 10; rr(g, l.x - hw, l.y - hh, hw * 2, hh * 2, 60); g.fillStyle = '#2b2d42'; g.fill(); g.restore();
          g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.7)'; rr(g, l.x - hw, l.y - hh, hw * 2, hh * 2, 60); g.stroke();
          [['red', -140, ['#ff9a9a', '#c92a2a']], ['yellow', 0, ['#fff3a0', '#e6a700']], ['green', 140, ['#b2ffb8', '#2f9e44']]].forEach(([name, dy, c]) => {
            const on = l.color === name; g.save(); if (on) { g.shadowColor = c[0]; g.shadowBlur = 70; }
            g.beginPath(); g.arc(l.x, l.y + dy, 62, 0, 7); g.fillStyle = on ? c[0] : 'rgba(255,255,255,.12)'; g.fill(); if (on) { g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); } g.restore();
          });
          if (sc.state === 'wait') shadowText(g, '기다려요! 움직이면 안 돼요', W / 2, 270, 64, l.color === 'yellow' ? '#ffe066' : '#ff9a9a');
          if (sc.state === 'go') { shadowText(g, '지금! 빨리 터치!', W / 2, 270, 90, '#8ce99a'); rr(g, W / 2 - 300, 330, 600 * clamp(1 - sc.gT / S.limit, 0, 1), 14, 7); g.fillStyle = '#8ce99a'; g.fill(); text(g, Math.round(sc.gT * 1000) + 'ms', W / 2, 375, 40, '#fff', 'center'); }
          if (sc.state === 'result') shadowText(g, sc.msg, W / 2, 270, 70, sc.msgOk ? '#8ce99a' : '#ff8a8a');
        }
      }
      banner(g, sc, S);
    },
  });
  const sc = gameShell(app, cfg); sc.auraCursor = true; // 손을 오라로 표시
  return sc;
}
