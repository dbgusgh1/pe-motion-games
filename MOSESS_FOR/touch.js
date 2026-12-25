// 순발력 게임(색깔 사냥꾼) + 운동 게임(팔 쭉쭉 체조)
import { W, H, textW, fx, sprite, img, mascot, rr, text, shadowText, sfx, burst, floatText, star, rand, randInt, clamp, shuffle } from './core.js';
import { input } from './hand.js';
import { Button, updateButtons, drawButton, pickHint } from './ui.js';
import { drawBodyStatus } from './body.js';

const COLORS = [['빨간색', '#ff4d4d', 355], ['파란색', '#4d94ff', 210], ['노란색', '#ffd43b', 50], ['초록색', '#40c057', 125], ['보라색', '#b57bff', 280]];
const MON = ['slime', 'slime2', 'goblin', 'skeleton', 'bat', 'spider', 'ghost', 'lich', 'mimic', 'golem'];
const BASE_HUE = { square: 125, circle: 205, triangle: 48 }; // 원본 그림의 색 (초록 네모, 파랑 동그라미, 노랑 세모)
const NATURAL = { '노란색': 'triangle', '파란색': 'circle', '초록색': 'square' }; // 원래 색이 맞는 도형 (색조 회전은 노랑이 탁해짐)
const hueOf = (tg) => (tg.hue - BASE_HUE[tg.shape] + 360) % 360;

function shapePath(g, shape, r) {
  g.beginPath();
  if (shape === 'circle') g.arc(0, 0, r, 0, 7);
  else if (shape === 'square') { rr(g, -r * .85, -r * .85, r * 1.7, r * 1.7, r * .3); }
  else if (shape === 'star') { for (let i = 0; i < 10; i++) { const rr_ = i % 2 ? r * .5 : r * 1.1, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * rr_, Math.sin(a) * rr_); } g.closePath(); }
  else { g.moveTo(0, -r * 1.05); g.lineTo(r * 1.05, r * .8); g.lineTo(-r * 1.05, r * .8); g.closePath(); }
}
function drawBubble(g, tg, t) {
  if (tg.kind && tg.kind !== 'shape') return drawSpecial(g, tg, t);
  if (img('obj_' + tg.shape)) {
    g.save(); if (!tg.clear) g.globalAlpha = 0.45;
    const s = Math.min(1, tg.age * 6) * (tg.life < 0.5 ? tg.life / 0.5 : 1), by = tg.y + Math.sin(t * 3 + tg.ph) * 6;
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
    sprite(g, 'obj_' + tg.shape, tg.x, by, tg.r * 2.5 * s, { hue: hueOf(tg), rot: Math.sin(t * 2 + tg.ph) * 0.12 });
    g.restore(); return;
  }
  g.save(); if (!tg.clear) g.globalAlpha = 0.45; g.translate(tg.x, tg.y + Math.sin(t * 3 + tg.ph) * 6);
  const s = Math.min(1, tg.age * 6) * (tg.life < 0.5 ? tg.life / 0.5 : 1); g.scale(s, s);
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 16; g.shadowOffsetY = 8;
  const gr = g.createRadialGradient(-tg.r * .3, -tg.r * .35, tg.r * .1, 0, 0, tg.r * 1.2);
  gr.addColorStop(0, '#fff'); gr.addColorStop(.25, tg.col); gr.addColorStop(1, shade(tg.col));
  shapePath(g, tg.shape, tg.r); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
  g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke();
  g.restore();
}
function drawSpecial(g, tg, t) {
  g.save(); if (!tg.clear) g.globalAlpha = 0.45;
  const s = Math.min(1, tg.age * 6) * (tg.life < 0.5 ? tg.life / 0.5 : 1), by = tg.y + Math.sin(t * 3 + tg.ph) * 8;
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
  sprite(g, tg.kind === 'monster' ? 'mon_' + tg.mon + '_idle' : 'obj_bln_1', tg.x, by, (tg.kind === 'monster' ? 170 : 250) * s, { rot: Math.sin(t * 3 + tg.ph) * 0.06 });
  g.restore();
}
function shade(hex) { const n = parseInt(hex.slice(1), 16); const f = .55; return `rgb(${(n >> 16) * f | 0},${((n >> 8) & 255) * f | 0},${(n & 255) * f | 0})`; }

export function gameShell(app, cfg) {
  const sc = { buttons: [], phase: 'ready', score: 0, combo: 0, best: 0, time: 0, targets: [], count: 0, miss: 0, countdown: 3 };
  const back = () => new Button({ x: 40, y: 30, w: 220, h: 90, label: '← 메뉴', color: '#555c70', fontSize: 40, dwellTime: 0.8, onClick: () => app.go(cfg.backTo || 'menu') });
  sc.enter = () => { input.range = cfg.range; cfg.onEnter && cfg.onEnter(sc); sc.reset(); };
  sc.leave = () => { cfg.onLeave && cfg.onLeave(sc); };
  sc.finish = () => { sc.time = 0; }; // 게임을 조기 종료(승리·패배)
  Object.defineProperties(sc, { // main.js가 읽는 화면 설정: 시작 화면에서는 배경을 옅게, 카메라를 진하게
    videoAlpha: { configurable: true, get: () => (input.mode === 'camera' && sc.phase === 'ready') ? 0.85 : undefined },
    bgAlpha: { configurable: true, get: () => (input.mode === 'camera' && sc.phase === 'ready') ? 0.3 : 1 },
    hideCursor: { configurable: true, get: () => !!cfg.previewDraw && sc.phase !== 'done' }, // 칼을 쥐는 게임은 동그라미 커서 대신 칼+장갑
  });
  sc.reset = () => {
    Object.assign(sc, { doneTitle: '', phase: 'ready', score: 0, combo: 0, best: 0, time: cfg.duration, targets: [], count: 0, miss: 0, countdown: 3 });
    sc.buttons = [back(), new Button({ x: W / 2 - 280, y: 370, w: 560, h: 180, label: '시작!', color: '#51cf66', fontSize: 80, dwellTime: 0.9, onClick: () => { sc.phase = 'count'; sc.countdown = 2.99; /* 시작 전 3, 2, 1 */ sc.buttons = [back()]; cfg.init && cfg.init(sc); } }), ...(cfg.extraButtons ? cfg.extraButtons(sc) : [])]; // extraButtons: 게임이 시작 화면에 붙이는 버튼 (몬스터전 직업 선택)
  };
  sc.hit = (tg, good) => {
    if (good) {
      sc.combo++; sc.best = Math.max(sc.best, sc.combo); sc.count++;
      const pts = 10 * Math.min(5, 1 + Math.floor(sc.combo / 3)); sc.score += pts;
      burst(tg.x, tg.y, tg.col, 22, 600); floatText(tg.x, tg.y - 40, `+${pts}`, '#fff'); sfx.pop();
    } else { sc.combo = 0; sc.miss++; sc.score = Math.max(0, sc.score - 5); burst(tg.x, tg.y, '#888', 12, 300); floatText(tg.x, tg.y - 40, '앗!', '#ff8a8a'); sfx.bad(); }
  };
  sc.update = (dt) => {
    updateButtons(sc.buttons, dt);
    if (sc.phase === 'count') { const before = Math.ceil(sc.countdown); sc.countdown -= dt; if (Math.ceil(sc.countdown) !== before) sfx.tick(); if (sc.countdown <= 0) { sc.phase = 'play'; sc.buttons = [back()]; sfx.good(); } }
    if ((sc.phase === 'ready' || sc.phase === 'count') && cfg.previewStep) cfg.previewStep(sc, dt); // 시작 전에도 칼을 휘둘러 볼 수 있게
    if (sc.phase === 'play') {
      sc.time -= dt;
      cfg.step(sc, dt);
      if (sc.time <= 0) { sc.phase = 'done'; sfx.win(); burst(W / 2, 400, '#ffd84a', 80, 900);
        sc.buttons = [new Button({ x: 560, y: 250, w: 380, h: 130, label: '다시 하기', color: '#51cf66', onClick: () => sc.reset() }), new Button({ x: 980, y: 250, w: 380, h: 130, label: cfg.backTo ? '게임 선택' : '메뉴로', color: '#555c70', onClick: () => app.go(cfg.backTo || 'menu') })]; cfg.onDone && cfg.onDone(sc); }
    }
  };
  sc.draw = (g, t) => {
    if (sc.phase === 'ready') {
      // 배치: 위 제목 → 가운데 큰 시작 버튼(y 370~550) → 버튼 고르는 법 → 아래 설명(규칙)
      const rules = typeof cfg.rules === 'function' ? cfg.rules() : cfg.rules;
      const nLines = rules ? rules.length : 1 + (cfg.descLines || []).length, RY = nLines > 3 ? 665 : 700, RS = nLines > 3 ? 84 : 92; // 규칙이 4줄이면 조금 촘촘히
      if (input.mode === 'camera') { // 카메라가 잘 보이게: 글자 뒤에만 어두운 판을 깔아 읽기 쉽게
        rr(g, W / 2 - 560, 95, 1120, 150, 50); g.fillStyle = 'rgba(8,12,40,.55)'; g.fill();
        rr(g, W / 2 - 560, RY - 60, 1120, 30 + nLines * RS, 46); g.fill();
      }
      shadowText(g, cfg.title, W / 2, 175, 100, '#fff');
      if (cfg.titleIcon) sprite(g, cfg.titleIcon, W / 2 - textW(g, cfg.title, 100) / 2 - 100, 170, 170);
      text(g, pickHint(), W / 2, 605, 36, '#ffe066', 'center');
      if (rules) rules.forEach(([k, v], i) => { // 간단한 규칙 한 줄: [공격] 팔 휘두르기
        const y = RY + i * RS, col = ['#ff6b6b', '#4dabf7', '#51cf66', '#ffa94d'][i % 4];
        rr(g, W / 2 - 430, y - 38, 240, 76, 38); g.fillStyle = col; g.fill();
        text(g, k, W / 2 - 310, y + 2, 44, '#fff', 'center', 900); text(g, v, W / 2 - 150, y + 2, 50, '#fff', 'left', 800);
      });
      else { text(g, cfg.desc, W / 2, RY, 44, '#cfe3ff', 'center'); (cfg.descLines || []).forEach((l, i) => text(g, l, W / 2, RY + 70 + i * 56, 36, 'rgba(255,255,255,.8)', 'center', 700)); }
      mascot(g, cfg.hero || 'cheer', 330, 1040, cfg.heroH || 480, t, 14);
      cfg.readyDraw && cfg.readyDraw(g, sc, t);
      drawBodyStatus(g);
      cfg.previewDraw && cfg.previewDraw(g, sc, t);
    } else if (sc.phase === 'count') {
      cfg.previewDraw && cfg.previewDraw(g, sc, t);
      shadowText(g, String(Math.ceil(sc.countdown)), W / 2, H / 2, 300, '#ffe066');
    } else if (sc.phase === 'play') {
      cfg.draw(g, sc, t);
      text(g, `점수 ${sc.score}`, W - 60, 60, 56, '#fff', 'right'); if (!cfg.noTimer) text(g, `⏱ ${Math.ceil(sc.time)}`, W - 60, 125, 52, '#ffd84a', 'right');
      if (sc.combo >= 3) shadowText(g, `${sc.combo} 콤보!`, 300, 200, 64, '#ffa94d', 'left');
    } else if (sc.phase === 'done' && cfg.doneDraw && cfg.doneDraw(g, sc, t)) {
      // 장면이 끝 화면을 직접 그림 (예: 스코어보드)
    } else if (sc.phase === 'done') {
      // 배치: 제목 → 버튼(y 250~380) → 그 아래 큰 점수 → 기록 → 별
      shadowText(g, sc.doneTitle || '끝! 참 잘했어요', W / 2, 150, 90, '#ffe066');
      shadowText(g, `점수 ${sc.score}`, W / 2, 590, 180, '#fff');
      text(g, `${cfg.unit} ${sc.count}번 · 최고 콤보 ${sc.best} · 실수 ${sc.miss}`, W / 2, 740, 54, '#cfe3ff', 'center');
      const stars = cfg.stars ? cfg.stars(sc) : (sc.score > cfg.star3 ? 3 : sc.score > cfg.star2 ? 2 : sc.score > cfg.star1 ? 1 : 0);
      for (let i = 0; i < 3; i++) star(g, W / 2 - 180 + i * 180, 870, 78, i < stars ? '#ffd84a' : 'rgba(255,255,255,.25)');
      mascot(g, stars >= 2 ? 'chr_win' : stars >= 1 ? 'chr_ok' : 'chr_sad', 1730, 1060, 360, t, stars >= 1 ? 14 : 0);
    }
    sc.buttons.forEach(b => drawButton(g, b));
  };
  return sc;
}
