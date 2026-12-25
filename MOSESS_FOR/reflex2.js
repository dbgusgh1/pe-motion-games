// 순발력 게임 추가: 빛 터치 / 별 잡기·폭탄 피하기 / 반대로 터치 / 박수 챌린지 (모두 20스테이지, 하트 5개, 스코어보드)
import { W, H, sprite, rr, text, shadowText, sfx, burst, floatText, rand, randInt, shuffle, clamp } from './core.js';
import { input } from './hand.js';
import { hud, banner, stageStep, stageClear, loseHeart, initCommon, brainCfg } from './brain.js';
import { gameShell } from './touch.js';

const rcfg = (o) => brainCfg({ backTo: 'reflex', ...o });
const flashRed = (g, sc) => { if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); } };
const handPts = (h) => [[h.x, h.y], ...(h.openX !== undefined ? [[h.openX, h.openY]] : [])];
const near = (cx, cy, r) => input.hands.some(h => handPts(h).some(([px, py]) => Math.hypot(px - cx, py - cy) < r));
const TITLES = (arr, fallback) => (i) => arr[i] || fallback + ' ' + (i + 1);

// ═════════════ 1. 빛 터치 ═════════════
// 동그라미가 아무 데서나 번쩍! 나타남 (줄 맞춰 서 있지 않음). 크기를 바꾸려면 FLASH_R만 고치면 됨
const FLASH_R = 46;
const FLASH = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, lit: 1 + Math.floor(i / 6), limit: Math.max(0.65, 2.3 - i * 0.08),
  fake: i >= 5 ? Math.min(0.5, 0.15 + i * 0.02) : 0, rounds: Math.ceil((20 + i) / (1 + Math.floor(i / 6))),
  title: TITLES(['번쩍 시작', '조금 더 빨리', '여기저기서 번쩍', '더 빨리', '빨간 불은 가짜'], '번쩍 도전')(i),
  rule: i < 5 ? '불빛을 터치하세요!' : '불빛을 터치하세요! 빨간불은 터치하지 마세요',
}));
export function createFlashScene(app) {
  const newRound = (sc) => {
    const S = sc.S, n = S.lit + (Math.random() < S.fake ? 1 : 0), cells = [];
    for (let k = 0; k < n; k++) {
      let x, y, tries = 0; do { x = rand(200, W - 200); y = rand(290, H - 130); tries++; } while (tries < 60 && cells.some(c => Math.hypot(c.x - x, c.y - y) < 300));
      cells.push({ x, y, r: FLASH_R, st: (k >= S.lit || (k > 0 && Math.random() < S.fake * 0.6)) ? 'fake' : 'real', t: S.limit });
    }
    if (!cells.some(c => c.st === 'real')) cells[0].st = 'real';
    sc.cells = cells; sc.gap = 0;
  };
  const beginStage = (sc) => { sc.S = FLASH[sc.stage]; sc.cells = []; sc.b = { mode: 'intro', t: 2.4 }; sc.round = 0; sc.gap = 0.6; };
  const cfg = rcfg({
    board: 'flash', hero: 'chr_flash', heroH: 380, title: '빛 터치', titleIcon: 'chr_flash', unit: '빛',
    rules: [['터치', '불빛을 터치하세요!'], ['주의', '빨간불은 터치하지 마세요']],
    init(sc) { initCommon(sc, FLASH.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 빛 터치를 모두 클리어')) return;
      const S = sc.S;
      if (sc.gap > 0) { sc.gap -= dt; if (sc.gap <= 0) newRound(sc); return; }
      for (const c of sc.cells) {
        if (c.st === 'off') continue;
        c.t -= dt;
        if (near(c.x, c.y, c.r + 35)) {
          if (c.st === 'real') { c.st = 'off'; sc.score += 10 + Math.round(clamp(c.t / S.limit, 0, 1) * 10); sc.combo++; sfx.pop(); burst(c.x, c.y, '#ffd84a', 20, 500); }
          else { c.st = 'off'; loseHeart(sc, '빨간 불은 만지면 안 돼요!'); burst(c.x, c.y, '#ff6b6b', 20, 500); }
        } else if (c.t <= 0) { if (c.st === 'real') { c.st = 'off'; loseHeart(sc, '너무 늦었어요!'); } else c.st = 'off'; }
      }
      if (!sc.cells.some(c => c.st !== 'off')) { sc.round++; if (sc.round >= S.rounds) stageClear(sc); else sc.gap = 0.4; }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '번쩍 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') for (const c of sc.cells) {
        if (c.st === 'off') continue;
        const col = c.st === 'real' ? ['#fff7b0', '#ffc400'] : ['#ffb0b0', '#d62828'], k = clamp(c.t / S.limit, 0, 1);
        g.save(); g.shadowColor = col[1]; g.shadowBlur = 40; const gr = g.createRadialGradient(c.x - c.r * 0.3, c.y - c.r * 0.35, 3, c.x, c.y, c.r); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, col[0]); gr.addColorStop(1, col[1]);
        g.beginPath(); g.arc(c.x, c.y, c.r, 0, 7); g.fillStyle = gr; g.fill(); g.restore();
        g.beginPath(); g.arc(c.x, c.y, c.r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.lineWidth = 7; g.strokeStyle = '#fff'; g.stroke();
        if (c.st === 'fake') text(g, '✕', c.x, c.y + 3, c.r * 1.1, '#fff', 'center', 900);
      }
      banner(g, sc, S);
    },
  });
  { const sc = gameShell(app, cfg); sc.auraCursor = true; return sc; } // 손을 오라+잔상으로 표시
}

// ═════════════ 2. 별 잡기 (2분 동안 쏟아지는 별 — 몇 개나 잡나?) ═════════════
const STAR_TIME = 120;
const BOMB_SPEED = 380; // 폭탄이 떨어지는 속도(px/초): 처음 별 속도와 같고, 시간이 지나도 변하지 않음
const GEMCOL = { emerald: '#2ee6a6', ruby: '#ff4d6d', sapphire: '#4d94ff', rainbow: '#ffd43b' };
const BURST_COMBO = 100, BURST_SEC = 5; // 100콤보마다 5초간 보석 별이 쏟아지는 버스트 타임
export function createStarScene(app) {
  const cfg = rcfg({
    board: 'star', hero: 'chr_star', heroH: 380, title: '별 잡기', titleIcon: 'chr_star', unit: '별',
    duration: STAR_TIME, noTimer: false,
    labels: { head: (sc) => '별 ' + (sc.cleared || 0) + '개 잡았어요!', rec: '개', col: '잡은 별', suf: '개' },
    stars: (sc) => { const c = sc.cleared || 0; return c >= 300 ? 3 : c >= 200 ? 2 : c >= 100 ? 1 : 0; },
    rules: [['잡기', '2분 동안 별을 잡으세요'], ['보너스', '100콤보 달성하면 버스트 타임!'], ['주의', '폭탄은 터치하지 마세요']],
    init(sc) { sc.items = []; sc.stars = 0; sc.cleared = 0; sc.spT = 0.5; sc.hearts = 0; sc.flash = 0; sc.bombs = 0; sc.burstT = 0; sc.nextBurst = BURST_COMBO; sc.bursts = 0; },
    step(sc, dt) {
      const el = STAR_TIME - sc.time, k = clamp(el / STAR_TIME, 0, 1); sc.flash = Math.max(0, sc.flash - dt);
      // 버스트 타임: 콤보가 목표에 닿으면 5초 동안 폭탄 없이 보석 별(에메랄드·루비·사파이어·무지개)만 미친 듯이 쏟아짐
      if (sc.burstT > 0) { sc.burstT -= dt; if (sc.burstT <= 0) { sc.burstT = 0; sc.nextBurst = sc.combo + BURST_COMBO; } }
      else if (sc.combo >= sc.nextBurst) { sc.burstT = BURST_SEC; sc.spT = 0; sc.bursts++; sfx.win(); burst(W / 2, 300, '#fff', 50, 1000); for (const c of Object.values(GEMCOL)) burst(W / 2, 400, c, 20, 900); }
      const bursting = sc.burstT > 0;
      const rate = bursting ? 22 : 2.5 + k * 9, speed = bursting ? 1000 : 380 + k * 780, bomb = 0.03 + k * 0.08; // 폭탄 확률 3%→11% (예전 10%→30%는 너무 많았음). 갈수록 미친 듯이 쏟아짐
      sc.spT -= dt; let guard = 0;
      while (sc.spT <= 0 && guard++ < 12) { sc.spT += rand(0.6, 1.4) / rate; const r = Math.random(), kind = bursting ? (r < 0.3 ? 'emerald' : r < 0.55 ? 'ruby' : r < 0.8 ? 'sapphire' : 'rainbow') : (r < bomb ? 'bomb' : r < bomb + 0.035 ? 'rainbow' : r < bomb + 0.035 + 0.1 ? 'emerald' : 'gold'); sc.items.push({ x: rand(150, W - 150), y: -80, vy: (kind === 'bomb' ? BOMB_SPEED : speed) * rand(0.8, 1.25) * (kind === 'rainbow' ? 1.15 : 1), kind, // 폭탄은 게임 처음 속도 그대로 (별은 갈수록 빨라져도 폭탄은 안 빨라짐)
       bomb: kind === 'bomb', rot: rand(0, 6), dead: false }); }
      for (const it of sc.items) {
        it.y += it.vy * dt; it.rot += dt * 2;
        if (it.y > H + 100) { it.dead = true; continue; }
        if (it.kind !== 'gold' && !it.bomb) { if (Math.random() < dt * (bursting ? 2.5 : 14)) burst(it.x + rand(-50, 50), it.y + rand(-50, 50), it.kind === 'rainbow' ? ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#b57bff'][randInt(0, 4)] : GEMCOL[it.kind], 1, 90); } // 반짝이는 꼬리
        if (near(it.x, it.y, it.kind === 'gold' || it.bomb ? 90 : 115)) {
          it.dead = true;
          if (it.bomb) { sc.stars = Math.max(0, sc.stars - 3); sc.cleared = sc.stars; sc.score = sc.stars * 10; sc.combo = 0; sc.nextBurst = BURST_COMBO; sc.flash = 0.35; sfx.bad(); burst(it.x, it.y, '#ff9f43', 36, 800); floatText(it.x, it.y - 60, '-3', '#ff8a8a'); }
          else { const val = it.kind === 'rainbow' ? 10 : (it.kind === 'ruby' || it.kind === 'sapphire') ? 5 : it.kind === 'emerald' ? 3 : 1; sc.stars += val; sc.cleared = sc.stars; sc.score = sc.stars * 10; sc.combo++; sc.best = Math.max(sc.best, sc.combo);
            if (bursting) { if (sc.stars % 4 === 0) sfx.good(); burst(it.x, it.y, GEMCOL[it.kind], 8, 500); if (it.kind === 'rainbow') floatText(it.x, it.y - 70, '+10', '#fff'); } // 버스트 중엔 가볍게
            else if (it.kind === 'rainbow') { sfx.win(); for (const c of ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#b57bff']) burst(it.x, it.y, c, 12, 800); floatText(it.x, it.y - 70, '+10 무지개!', '#fff'); }
            else if (it.kind === 'ruby' || it.kind === 'sapphire') { sfx.good(); burst(it.x, it.y, GEMCOL[it.kind], 24, 650); floatText(it.x, it.y - 70, '+5', GEMCOL[it.kind]); }
            else if (it.kind === 'emerald') { sfx.good(); burst(it.x, it.y, '#2ee6a6', 24, 650); floatText(it.x, it.y - 70, '+3', '#7dffd0'); }
            else { if (sc.stars % 5 === 0) sfx.pop(); burst(it.x, it.y, '#ffd84a', 12, 450); } }
        }
      }
      sc.items = sc.items.filter(i => !i.dead);
    },
    draw(g, sc, t) {
      flashRed(g, sc); const bursting = sc.burstT > 0;
      if (bursting) { g.fillStyle = 'hsla(' + ((t * 300) % 360) + ',100%,60%,.13)'; g.fillRect(0, 0, W, H); }
      if (!bursting) { const base = (sc.nextBurst || BURST_COMBO) - BURST_COMBO, got = Math.max(0, (sc.combo || 0) - base), prog = clamp(got / BURST_COMBO, 0, 1);
        rr(g, W / 2 - 250, 186, 500, 18, 9); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); rr(g, W / 2 - 250, 186, Math.max(0.1, 500 * prog), 18, 9); g.fillStyle = prog > 0.8 ? '#ff9f1a' : '#ffd43b'; g.fill();
        shadowText(g, '버스트까지 ' + Math.max(0, BURST_COMBO - got) + ' 콤보', W / 2, 238, 30, '#fff'); }
      for (const it of sc.items) {
        g.save(); g.translate(it.x, it.y); g.rotate(Math.sin(it.rot) * 0.3);
        if (it.bomb) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 14; g.beginPath(); g.arc(0, 8, 60, 0, 7); const gr = g.createRadialGradient(-20, -14, 6, 0, 8, 62); gr.addColorStop(0, '#6c757d'); gr.addColorStop(1, '#111'); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
          g.strokeStyle = '#c9a063'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, -50); g.quadraticCurveTo(14, -78, 36, -76); g.stroke(); g.fillStyle = Math.sin(t * 25) > 0 ? '#ffd43b' : '#ff6b00'; g.beginPath(); g.arc(38, -78, 12, 0, 7); g.fill();
          g.lineWidth = 6; g.setLineDash([12, 8]); g.strokeStyle = 'rgba(255,70,70,.9)'; g.beginPath(); g.arc(0, 8, 76, 0, 7); g.stroke(); g.setLineDash([]); }
        else {
          const special = it.kind !== 'gold', k = it.kind === 'rainbow' ? 1.35 : (it.kind === 'emerald' || it.kind === 'ruby' || it.kind === 'sapphire') ? 1.2 : 1, pulse = special ? 1 + 0.08 * Math.sin(t * 8 + it.rot) : 1;
          g.scale(k * pulse, k * pulse);
          const path = () => { g.beginPath(); for (let q = 0; q < 10; q++) { const a = -Math.PI / 2 + q * Math.PI / 5, r = q % 2 ? 34 : 74; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
          if (it.kind === 'rainbow') {
            g.shadowColor = 'hsl(' + ((t * 220) % 360) + ',100%,62%)'; g.shadowBlur = 60; path();
            const cg = g.createConicGradient ? g.createConicGradient(t * 2.5, 0, 0) : null;
            if (cg) { ['#ff4d4d', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa', '#f06595', '#ff4d4d'].forEach((c, i, arr) => cg.addColorStop(i / (arr.length - 1), c)); g.fillStyle = cg; } else g.fillStyle = 'hsl(' + ((t * 220) % 360) + ',100%,60%)';
            g.fill(); g.lineWidth = 7; g.strokeStyle = '#fff'; g.stroke();
          } else if (it.kind === 'ruby' || it.kind === 'sapphire') {
            const rb = it.kind === 'ruby' ? ['#ffd0da', '#ff4d6d', '#8f0f2c'] : ['#d6ecff', '#4d94ff', '#0b3a99'];
            g.shadowColor = rb[1]; g.shadowBlur = 50; path(); const sg = g.createLinearGradient(-70, -70, 70, 70); sg.addColorStop(0, rb[0]); sg.addColorStop(0.35, rb[1]); sg.addColorStop(1, rb[2]); g.fillStyle = sg; g.fill(); g.lineWidth = 6; g.strokeStyle = rb[0]; g.stroke();
            g.shadowColor = 'transparent'; g.beginPath(); g.moveTo(-18, -30); g.lineTo(0, -52); g.lineTo(12, -30); g.closePath(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); // 보석 반짝임
          } else if (it.kind === 'emerald') {
            g.shadowColor = '#2ee6a6'; g.shadowBlur = 50; path(); const eg = g.createLinearGradient(-70, -70, 70, 70); eg.addColorStop(0, '#c9ffee'); eg.addColorStop(0.35, '#2ee6a6'); eg.addColorStop(1, '#0a8f62'); g.fillStyle = eg; g.fill(); g.lineWidth = 6; g.strokeStyle = '#d8fff0'; g.stroke();
            g.shadowColor = 'transparent'; g.beginPath(); g.moveTo(-18, -30); g.lineTo(0, -52); g.lineTo(12, -30); g.closePath(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); // 보석 반짝임
          } else { g.shadowColor = '#ffd43b'; g.shadowBlur = 36; path(); g.fillStyle = '#ffd43b'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff3a0'; g.stroke(); }
        }
        g.restore();
      }
      shadowText(g, '⭐ ' + sc.stars, W / 2, 120, 110, '#ffe066');
      if (bursting) { const pulse = 1 + 0.06 * Math.sin(t * 14); shadowText(g, '🌈 BURST TIME!  ' + Math.ceil(sc.burstT), W / 2, 250, 96 * pulse, 'hsl(' + ((t * 300) % 360) + ',100%,75%)'); }
    },
  });
  { const sc = gameShell(app, cfg); sc.auraCursor = true; return sc; } // 손을 오라+잔상으로 표시
}

// ═════════════ 3. 반대로 터치 ═════════════
const OPP = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, pads: i < 5 ? 2 : 4, mixed: i >= 3, rounds: 20 + Math.floor(i * 0.8), limit: Math.max(0.85, 2.8 - i * 0.1),
  title: TITLES(['반대쪽을 터치', '조금 더 빨리', '더 빨리', '같은 쪽도 있어요', '규칙을 잘 봐요', '위아래도 생겼어요'], '반대로 도전')(i),
  rule: i < 3 ? '화살표 반대쪽을 터치하세요' : '“같은 쪽/반대쪽” 표시대로 터치하세요',
}));
const DIRS = { L: { x: 330, y: 640, n: '왼쪽', ar: [-1, 0], op: 'R', col: '#4d94ff' }, R: { x: 1590, y: 640, n: '오른쪽', ar: [1, 0], op: 'L', col: '#ff6b6b' }, U: { x: 960, y: 400, n: '위', ar: [0, -1], op: 'D', col: '#51cf66' }, D: { x: 960, y: 900, n: '아래', ar: [0, 1], op: 'U', col: '#ffd43b' } };
export function createOppositeScene(app) {
  const newRound = (sc) => {
    const S = sc.S, keys = S.pads === 2 ? ['L', 'R'] : ['L', 'R', 'U', 'D'];
    sc.dir = keys[randInt(0, keys.length - 1)]; sc.rule = S.mixed && Math.random() < 0.45 ? 'same' : 'opp'; sc.target = sc.rule === 'same' ? sc.dir : DIRS[sc.dir].op; sc.lim = S.limit; sc.wait = 0; sc.pads = keys; sc.res = 0;
  };
  const beginStage = (sc) => { sc.S = OPP[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.round = 0; sc.free = {}; newRound(sc); sc.wait = 0.7; sc.dir = null; };
  const cfg = rcfg({
    board: 'opp', hero: 'chr_opp', heroH: 380, title: '반대로 터치', titleIcon: 'chr_opp', unit: '터치',
    rules: [['터치', '화살표 반대쪽을 터치하세요'], ['주의', '“같은 쪽” 표시면 같은 쪽']],
    init(sc) { initCommon(sc, OPP.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 반대로 터치를 모두 클리어')) return;
      const S = sc.S;
      if (sc.wait > 0) { sc.wait -= dt; if (sc.wait <= 0 && !sc.dir) newRound(sc); if (sc.res > 0) sc.res -= dt; return; }
      let touched = null;
      for (const k of sc.pads) { const d = DIRS[k], inside = near(d.x, d.y, 170); if (inside) { if ((sc.free[k] || 0) > 0.25 && !touched) touched = k; sc.free[k] = 0; } else sc.free[k] = (sc.free[k] || 0) + dt; }
      sc.lim -= dt;
      const next = () => { sc.round++; if (sc.round >= S.rounds) stageClear(sc); else { sc.dir = null; sc.wait = 0.6; } };
      if (touched) {
        if (touched === sc.target) { sc.score += 10 + Math.round(clamp(sc.lim / S.limit, 0, 1) * 10); sc.combo++; sfx.good(); burst(DIRS[touched].x, DIRS[touched].y, '#8ce99a', 24, 600); next(); }
        else { loseHeart(sc, '다른 쪽이에요!'); if (sc.hearts > 0) next(); }
      } else if (sc.lim <= 0) { loseHeart(sc, '너무 늦었어요!'); if (sc.hearts > 0) next(); }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '문제 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        for (const k of sc.pads) { const d = DIRS[k]; rr(g, d.x - 170, d.y - 125, 340, 250, 50); g.fillStyle = d.col + '55'; g.fill(); g.lineWidth = 8; g.strokeStyle = d.col; g.stroke(); text(g, d.n, d.x, d.y + 10, 64, '#fff', 'center', 900); }
        if (sc.dir) {
          const a = DIRS[sc.dir].ar; g.save(); g.translate(W / 2, 640); g.rotate(Math.atan2(a[1], a[0])); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 16;
          g.beginPath(); g.moveTo(-90, -40); g.lineTo(20, -40); g.lineTo(20, -85); g.lineTo(120, 0); g.lineTo(20, 85); g.lineTo(20, 40); g.lineTo(-90, 40); g.closePath(); g.fill(); g.restore();
          const same = sc.rule === 'same'; rr(g, W / 2 - 230, 770, 460, 90, 45); g.fillStyle = same ? '#2f9e44' : '#e8590c'; g.fill(); text(g, same ? '같은 쪽!' : '반대쪽!', W / 2, 818, 56, '#fff', 'center', 900);
          const k = clamp(sc.lim / S.limit, 0, 1); rr(g, W / 2 - 250, 880, 500, 12, 6); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); rr(g, W / 2 - 250, 880, 500 * k, 12, 6); g.fillStyle = k < 0.3 ? '#ff6b6b' : '#ffd43b'; g.fill();
        }
      }
      banner(g, sc, S);
    },
  });
  { const sc = gameShell(app, cfg); sc.auraCursor = true; return sc; } // 손을 오라+잔상으로 표시
}

// ═════════════ 4. 박수 챌린지 ═════════════
const CLAP = Array.from({ length: 20 }, (_, i) => {
  const n = 20 + i, rest = i < 5 ? 0 : Math.min(0.35, 0.1 + (i - 5) * 0.02), sync = i >= 10;
  return { no: i + 1, bpm: 70 + i * 5, n, rest, sync, maxMiss: Math.max(1, Math.floor(n * (0.45 - i * 0.02))),
    title: TITLES(['박수 시작', '조금 빠르게', '더 빠르게', '박자를 느껴요', '신나게'], '박수 도전')(i), rule: i < 5 ? '링이 가운데에 닿을 때 두 손을 짝!' : rest ? '× 표시는 쉬는 박자! 치면 안 돼요' : '링이 닿을 때 두 손을 짝!' };
});
CLAP.forEach(s => { s.rule = s.rest > 0 ? '링이 닿을 때 두 손을 모으세요! ×는 치지 마세요' : '링이 닿을 때 두 손을 모으세요'; });
export function createClapScene(app) {
  const APPROACH = 1.1, WIN = 0.28;
  const beginStage = (sc) => {
    const S = sc.S = CLAP[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.beats = []; let t = 1.8; const base = 60 / S.bpm;
    for (let i = 0; i < S.n; i++) { sc.beats.push({ t, rest: i > 1 && Math.random() < S.rest, done: false, res: '' }); t += base * (S.sync && Math.random() < 0.35 ? 0.5 : 1); }
    sc.pt = 0; sc.misses = 0; sc.prev = false; sc.endT = 0; sc.fx = [];
  };
  const cfg = rcfg({
    board: 'clap', hero: 'chr_clap', heroH: 380, title: '박수 챌린지', titleIcon: 'chr_clap', unit: '박수',
    rules: [['박수', '링이 닿을 때 두 손을 모으세요'], ['주의', '× 표시는 치지 마세요']],
    init(sc) { initCommon(sc, CLAP.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 박수 챌린지를 모두 클리어')) return;
      const S = sc.S; sc.pt += dt;
      const now = input.mode === 'mouse' ? input.hands.some(h => h.grabDown) : !!input.pair, clap = now && !sc.prev; sc.prev = now;
      for (const b of sc.beats) if (!b.fired && sc.pt >= b.t) { b.fired = true; if (!b.rest) sfx.hat(); } // 박자 소리(쉬는 박자는 소리 없음)
      if (clap) {
        const b = sc.beats.find(q => !q.done && Math.abs(sc.pt - q.t) < WIN);
        if (!b) { sc.misses++; sc.combo = 0; sfx.bad(); sc.fx.push({ txt: '엇!', col: '#ff8a8a', t: 0.6 }); }
        else if (b.rest) { b.done = true; b.res = 'bad'; sc.misses++; sc.combo = 0; sfx.bad(); sc.fx.push({ txt: '쉬는 박자!', col: '#ff8a8a', t: 0.7 }); }
        else { b.done = true; const perfect = Math.abs(sc.pt - b.t) < 0.12; b.res = 'ok'; sc.score += perfect ? 20 : 10; sc.combo++; sfx.good(); burst(W / 2, 600, perfect ? '#ffd84a' : '#8ce99a', 24, 600); sc.fx.push({ txt: perfect ? '완벽!' : '좋아요', col: perfect ? '#ffd43b' : '#8ce99a', t: 0.6 }); }
      }
      for (const b of sc.beats) if (!b.done && sc.pt > b.t + WIN) { b.done = true; if (b.rest) b.res = 'ok'; else { b.res = 'bad'; sc.misses++; sc.combo = 0; sc.fx.push({ txt: '놓쳤어요', col: '#ff8a8a', t: 0.6 }); } }
      sc.fx.forEach(f => { f.t -= dt; }); sc.fx = sc.fx.filter(f => f.t > 0);
      if (sc.beats.every(b => b.done)) { sc.endT += dt; if (sc.endT > 0.6) { if (sc.misses <= S.maxMiss) stageClear(sc, (S.maxMiss - sc.misses) * 5); else { loseHeart(sc, '틀린 박수가 많아요! 다시 해요'); if (sc.hearts > 0) beginStage(sc); } } }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '실수 ' + sc.misses + ' / ' + S.maxMiss); flashRed(g, sc);
      if (sc.b.mode === 'fight') {
        const cx = W / 2, cy = 620; g.beginPath(); g.arc(cx, cy, 110, 0, 7); g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill();
        for (const b of sc.beats) {
          if (b.done && !b.res) continue; const dtb = b.t - sc.pt; if (dtb > APPROACH || dtb < -0.5) continue;
          const k = clamp(dtb / APPROACH, 0, 1), r = 110 + k * 330, a = dtb < 0 ? 1 + dtb * 2 : 1 - k * 0.5;
          g.save(); g.globalAlpha = clamp(a, 0, 1); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.lineWidth = 16; g.strokeStyle = b.res === 'ok' ? '#8ce99a' : b.res === 'bad' ? '#ff6b6b' : b.rest ? '#9aa3b2' : '#ffd43b'; g.stroke();
          if (b.rest) text(g, '✕', cx, cy + 4, 120, '#9aa3b2', 'center', 900); g.restore();
        }
        shadowText(g, '두 손을 짝!', cx, 935, 54, '#fff');
        sc.fx.forEach((f, i) => shadowText(g, f.txt, cx, 380 - i * 10, 80, f.col));
      }
      banner(g, sc, S);
    },
  });
  return gameShell(app, cfg);
}

// ═════════════ 5. 불 빨리 누르기 ═════════════
// 화면 가득 버튼 20개. 켜진 불만 타타탁! 눌러요. 갈수록 한꺼번에 켜지는 불이 많아져서 온몸으로 움직여야 함
const TAP = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, n: 20 + i * 2, gap: Math.max(0.28, 0.95 - i * 0.035), life: Math.max(1.1, 3.2 - i * 0.1), conc: Math.min(10, 3 + Math.floor(i / 2.5)),
  fake: i >= 6 ? Math.min(0.3, 0.08 + (i - 6) * 0.016) : 0,
  title: TITLES(['켜진 불을 눌러요', '조금 더 많이', '더 빨리', '불이 늘어나요', '타타탁!'], '불 빨리 누르기')(i),
  rule: i < 6 ? '켜진 불만 빨리 누르세요' : '켜진 불만 누르세요! 빨간불은 안 돼요',
}));
export function createTapScene(app) {
  const COLS = 5, ROWS = 4, R = 78;
  const beginStage = (sc) => {
    sc.S = TAP[sc.stage]; sc.b = { mode: 'intro', t: 2.4 };
    sc.pads = Array.from({ length: COLS * ROWS }, (_, k) => ({ x: 320 + (k % COLS) * 320, y: 350 + Math.floor(k / COLS) * 200, st: 'off', t: 0 }));
    sc.spawned = 0; sc.miss = 0; sc.spT = 0.6;
  };
  const cfg = rcfg({
    board: 'tap', hero: 'chr_tap', heroH: 380, title: '불 빨리 누르기', titleIcon: 'chr_tap', unit: '불',
    rules: [['누르기', '켜진 불만 빨리 누르세요'], ['주의', '빨간불은 누르지 마세요']],
    init(sc) { initCommon(sc, TAP.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 불 빨리 누르기를 모두 클리어')) return;
      const S = sc.S, lit = sc.pads.filter(p => p.st !== 'off').length; sc.spT -= dt;
      if (sc.spawned < S.n && lit < S.conc && sc.spT <= 0) {
        const off = sc.pads.filter(p => p.st === 'off'); const p = off[randInt(0, off.length - 1)];
        p.st = Math.random() < S.fake ? 'fake' : 'real'; p.t = S.life; sc.spawned++; sc.spT = S.gap * rand(0.7, 1.3);
      }
      for (const p of sc.pads) {
        if (p.st === 'off') continue;
        p.t -= dt;
        if (near(p.x, p.y, R + 25)) {
          if (p.st === 'real') { sc.score += 10 + Math.round(clamp(p.t / S.life, 0, 1) * 10); sc.combo++; sfx.pop(); burst(p.x, p.y, '#ffd84a', 14, 520); }
          else { loseHeart(sc, '빨간불은 누르면 안 돼요!'); burst(p.x, p.y, '#ff6b6b', 18, 520); }
          p.st = 'off';
        } else if (p.t <= 0) {
          if (p.st === 'real') { sc.miss++; sc.combo = 0; sfx.tick(); if (sc.miss % 3 === 0) loseHeart(sc, '불을 3번 놓쳤어요!'); }
          p.st = 'off';
        }
      }
      if (sc.spawned >= S.n && !sc.pads.some(p => p.st !== 'off')) stageClear(sc);
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '남은 불 ' + Math.max(0, S.n - sc.spawned + sc.pads.filter(p => p.st !== 'off').length) + ' · 놓침 ' + (sc.miss % 3) + '/3'); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        rr(g, 130, 250, W - 260, 810, 50); g.fillStyle = 'rgba(8,12,40,.45)'; g.fill();
        for (const p of sc.pads) {
          g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.25)'; g.stroke();
          if (p.st === 'off') continue;
          const col = p.st === 'real' ? ['#fff7b0', '#ffc400'] : ['#ffb0b0', '#d62828'], k = clamp(p.t / S.life, 0, 1);
          g.save(); g.shadowColor = col[1]; g.shadowBlur = 45; const gr = g.createRadialGradient(p.x - R * 0.3, p.y - R * 0.35, 4, p.x, p.y, R); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, col[0]); gr.addColorStop(1, col[1]);
          g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.fillStyle = gr; g.fill(); g.restore();
          g.beginPath(); g.arc(p.x, p.y, R + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.lineWidth = 7; g.strokeStyle = k < 0.3 ? '#ff6b6b' : '#fff'; g.stroke();
          if (p.st === 'fake') text(g, '✕', p.x, p.y + 4, R * 1.1, '#fff', 'center', 900);
        }
      }
      banner(g, sc, S);
    },
  });
  { const sc = gameShell(app, cfg); sc.auraCursor = true; return sc; } // 손을 오라+잔상으로 표시
}
