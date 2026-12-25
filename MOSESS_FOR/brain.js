// 두뇌 게임 4가지: 분류하기 / 짝 맞추기 / 패턴 이어가기 / 숫자 순서 터치
// 모두 10스테이지(난이도 상승, 하트 5개)이고, 끝나면 친구 캐릭터를 골라 스코어보드에 기록함.
import { W, H, sprite, img, rr, text, shadowText, sfx, burst, floatText, rand, randInt, shuffle, clamp, textW } from './core.js';
import { input } from './hand.js';
import { Button, updateButtons, drawButton, pickHint } from './ui.js';
import { gameShell } from './touch.js';
import { setBodyMode } from './body.js';
import { saveRecord } from './scores.js';

const TOTAL = 10, HEARTS = 5;
export const FRIENDS10 = Array.from({ length: 10 }, (_, i) => 'friend_' + (i + 1));

// ───────────── 공통: 색·모양 그리기 ─────────────
const COLOR_HUE = { red: 355, blue: 205, green: 125, purple: 280 }, BASE_HUE = { circle: 205, square: 125, triangle: 48 };
const COLOR_KEYS = ['red', 'blue', 'green', 'purple'], SHAPE_KEYS = ['circle', 'square', 'triangle'];
const COLOR_NAME = { red: '빨강', blue: '파랑', green: '초록', purple: '보라' }, SHAPE_NAME = { circle: '동그라미', square: '네모', triangle: '세모' };
const COLOR_CSS = { red: '#ff5a5a', blue: '#4d94ff', green: '#40c057', purple: '#b57bff' };
const hueFor = (shape, color) => (COLOR_HUE[color] - BASE_HUE[shape] + 360) % 360;
const token = (g, shape, color, x, y, h, rot = 0) => sprite(g, 'obj_' + shape, x, y, h, { hue: hueFor(shape, color), rot });
function shapeIcon(g, shape, x, y, s, fill) { // 색이 없는 모양 그림(분류 상자용)
  g.save(); g.translate(x, y); g.fillStyle = fill; g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath();
  if (shape === 'circle') g.arc(0, 0, s / 2, 0, 7); else if (shape === 'square') g.rect(-s / 2, -s / 2, s, s);
  else { g.moveTo(0, -s / 2); g.lineTo(s / 2, s / 2); g.lineTo(-s / 2, s / 2); g.closePath(); }
  g.fill(); g.stroke(); g.restore();
}

// ───────────── 공통: 스테이지 틀 ─────────────
export const hud = (g, sc, S, extra) => {
  for (let i = 0; i < HEARTS; i++) shadowText(g, '❤', 330 + i * 56, 70, 52, i < sc.hearts ? '#ff4d6d' : 'rgba(255,255,255,.35)');
  // 칠판 배경은 위 가운데에 금색 문장이 있어서, 제목을 오른쪽으로 비켜 둠
  const bx = sc.hudRight ? 1480 : W / 2, ty = sc.hudRight ? 118 : 110, ts = sc.hudRight ? 36 : 44, ey = sc.hudRight ? 166 : 165;
  shadowText(g, '스테이지 ' + S.no + '/' + sc.total + ' · ' + S.title, bx, ty, ts, '#fff');
  if (extra) shadowText(g, extra, bx, ey, sc.hudRight ? 32 : 36, '#ffe066');
};
export const banner = (g, sc, S) => {
  if (sc.b.mode === 'intro') { shadowText(g, '스테이지 ' + S.no, W / 2, 380, 120, '#ffe066'); shadowText(g, S.title, W / 2, 500, 70, '#fff'); text(g, S.hint || S.rule, W / 2, 600, 46, '#cfe3ff', 'center'); }
  if (sc.b.mode === 'clear') shadowText(g, '스테이지 클리어! 🎉', W / 2, 480, 110, '#8ce99a');
};
// 안내·클리어 화면 처리. true를 돌려주면 이번 프레임은 게임 진행을 건너뜀
export function stageStep(sc, dt, beginStage, victory) {
  sc.flash = Math.max(0, sc.flash - dt);
  if (sc.b.mode === 'fight') return false;
  sc.b.t -= dt;
  if (sc.b.t <= 0) {
    if (sc.b.mode === 'intro') sc.b.mode = 'fight';
    else { sc.stage++; if (sc.stage >= sc.total) { sc.score += sc.hearts * 50; sc.doneTitle = victory; sc.finish(); } else beginStage(sc); }
  }
  return true;
}
export function stageClear(sc, bonus = 0) {
  sc.cleared = sc.S.no; sc.b = { mode: 'clear', t: 1.8 }; sc.score += 100 + sc.S.no * 10 + bonus; sc.hearts = Math.min(HEARTS, sc.hearts + 1); sfx.win(); burst(W / 2, 500, '#ffd84a', 50, 800);
}
export function loseHeart(sc, msg) {
  sc.hearts--; sc.combo = 0; sc.flash = 0.4; sfx.bad(); floatText(W / 2, 330, msg, '#ff8a8a');
  if (sc.hearts <= 0) { sc.doneTitle = '아쉬워요! 스테이지 ' + sc.S.no + '에서 멈췄어요'; sc.finish(); }
}
export const initCommon = (sc, total = 10) => Object.assign(sc, { stage: 0, cleared: 0, hearts: HEARTS, flash: 0, total });

// 사과(물건)를 집는 게임(분류하기·패턴)은 손가락 모양이 필요해서 전신 모드로는 할 수 없음 → 손 인식으로 바꿔 줌
export function handGuard(cfg) {
  const onEnter = cfg.onEnter, onLeave = cfg.onLeave, readyDraw = cfg.readyDraw;
  return {
    ...cfg,
    onEnter(sc) { sc.restoreBody = input.bodyMode; sc.bigNote = 0; if (input.bodyMode) { setBodyMode(false); sc.bigNote = 4; } onEnter && onEnter(sc); },
    onLeave(sc) { if (sc.restoreBody) { setBodyMode(true); sc.restoreBody = false; } onLeave && onLeave(sc); },
    readyDraw(g, sc, t) {
      readyDraw && readyDraw(g, sc, t);
      if (sc.bigNote > 0) { sc.bigNote -= 1 / 60; g.save(); g.globalAlpha = Math.min(1, sc.bigNote / 0.6);
        rr(g, W / 2 - 780, 290, 1560, 440, 50); g.fillStyle = 'rgba(8,12,40,.92)'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#ffd43b'; g.stroke();
        shadowText(g, '전신 모드는 쓸 수 없어요', W / 2, 420, 96, '#ffe066'); shadowText(g, '손 인식 모드로 들어갑니다', W / 2, 545, 80, '#fff');
        text(g, '물건을 집으려면 손가락이 보여야 해요 · 카메라 가까이에서 해요', W / 2, 650, 40, '#cfe3ff', 'center'); g.restore(); }
    },
  };
}

// ───────────── 공통: 물건 집기·놓기 ─────────────
function updateGrab(items, dt, onDrop) {
  for (const h of input.hands) if (h.grab && !items.some(q => q.held === h.id)) { // 주먹을 쥔 채 물건 근처에 오면 집힘
    let best = null, bd = 140;
    for (const it of items) { if (it.held || it.locked) continue; const d = Math.min(Math.hypot(it.x - h.openX, it.y - h.openY), Math.hypot(it.x - h.x, it.y - h.y)); if (d < bd) { bd = d; best = it; } }
    if (best) { best.held = h.id; best.offx = best.x - h.x; best.offy = best.y - h.y; best.pull = h.fist ? 1 : 0.3; sfx.grab(); }
  }
  for (const it of items) {
    if (!it.held) continue;
    const h = input.hands.find(q => q.id === it.held);
    if (!h || !h.grab) { it.held = null; sfx.drop(); onDrop(it); continue; } // 손을 펴면 놓음
    it.x += (h.x + it.offx * it.pull - it.x) * Math.min(1, dt * 22); it.y += (h.y + it.offy * it.pull - it.y) * Math.min(1, dt * 22);
  }
}

// ───────────── 공통: 끝나면 친구를 고르고 스코어보드 ─────────────
export function scoreFlow(board, labels, starsFn) {
  const L = { head: (sc) => '끝! ' + (sc.cleared || 0) + '스테이지 클리어', rec: '스테이지', col: '클리어 스테이지', suf: '단계', ...(labels || {}) };
  return {
    onDone(sc) {
      sc.doneButtons = sc.buttons; sc.stage2 = 'pick'; sc.saved = false;
      const cols = 5, cw = 250, ch = 270, gap = 30, x0 = (W - (cols * cw + (cols - 1) * gap)) / 2;
      sc.buttons = FRIENDS10.map((av, i) => new Button({
        x: x0 + (i % cols) * (cw + gap), y: 390 + Math.floor(i / cols) * (ch + 22), w: cw, h: ch, label: av, dwellTime: 1.0, /* 두 손을 모아야 고름 (전신 모드에서 양손이 따로 캐릭터를 골라 버리던 문제) */
        onClick: async () => {
          if (sc.saved) return; sc.saved = true;
          const res = await saveRecord(board, { avatar: av, count: sc.cleared || 0, score: sc.score, combo: 0 });
          Object.assign(sc, { myNum: res.num, rank: res.rank, board: res.board.slice(0, 10), stage2: 'board', buttons: sc.doneButtons }); sfx.win();
        },
        draw(g, b) { rr(g, b.x, b.y, b.w, b.h, 36); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); sprite(g, av, b.x + b.w / 2, b.y + b.h / 2, b.h - 30); },
      }));
    },
    doneDraw(g, sc) {
      const face = (() => { const n = starsFn ? starsFn(sc) : 1; return n >= 2 ? 'chr_win' : n >= 1 ? 'chr_ok' : 'chr_sad'; })(); // 결과에 맞는 표정
      if (sc.stage2 === 'board') {
        shadowText(g, '스코어보드', W / 2, 100, 64, '#ffe066');
        shadowText(g, '내 기록  ' + sc.rank + '위 · ' + (sc.cleared || 0) + L.rec + ' · ' + sc.score + '점', W / 2, 190, 60, sc.rank <= 3 ? '#ffd43b' : '#8ce99a');
        const x0 = W / 2 - 620; rr(g, x0, 415, 1240, 650, 40); g.fillStyle = 'rgba(8,12,40,.74)'; g.fill();
        const hd = (s, x, al) => text(g, s, x, 455, 28, 'rgba(255,255,255,.6)', al, 700); hd('순위', x0 + 80, 'center'); hd('친구', x0 + 250, 'left'); hd(L.col, x0 + 900, 'right'); hd('점수', x0 + 1170, 'right');
        sprite(g, face, 150, 1000, 300);
        (sc.board || []).forEach((r, i) => {
          const y = 505 + i * 55, me = r.num === sc.myNum;
          if (me) { rr(g, x0 + 24, y - 25, 1192, 50, 16); g.fillStyle = 'rgba(255,212,59,.28)'; g.fill(); }
          text(g, String(i + 1), x0 + 80, y, 38, i === 0 ? '#ffd43b' : '#fff', 'center');
          sprite(g, r.avatar, x0 + 175, y, 60); text(g, '손님 ' + r.num + (me ? '  ← 나' : ''), x0 + 250, y, 36, me ? '#ffd43b' : '#fff', 'left', 700);
          text(g, r.count + L.suf, x0 + 900, y, 38, '#8ce99a', 'right'); text(g, String(r.score), x0 + 1170, y, 36, '#fff', 'right', 700);
        });
        return true;
      }
      shadowText(g, L.head(sc), W / 2, 150, 96, '#ffe066');
      sprite(g, face, 190, 270, 320);
      text(g, '점수 ' + sc.score + ' · ' + (sc.doneTitle || ''), W / 2, 255, 44, '#cfe3ff', 'center');
      text(g, '내 친구를 골라 기록을 남겨요 · ' + pickHint(), W / 2, 335, 42, '#fff', 'center');
      return true;
    },
  };
}
export const brainCfg = (over) => ({
  backTo: 'brainhub', noTimer: true, duration: 7200, range: { lo: 0.16, hi: 0.84 }, star1: 0, star2: 0, star3: 0, descLines: [], desc: '',
  stars: (sc) => { const c = sc.cleared || 0, t = sc.total || 10; return c >= t * 0.75 ? 3 : c >= t * 0.4 ? 2 : c >= 3 ? 1 : 0; },
  ...scoreFlow(over.board, over.labels, over.stars || ((sc) => { const c = sc.cleared || 0, t = sc.total || 10; return c >= t * 0.75 ? 3 : c >= t * 0.4 ? 2 : c >= 3 ? 1 : 0; })), ...over,
  init(sc) { sc.hudRight = BOARD_GAMES.has(over.board); over.init && over.init(sc); },
});
const BOARD_GAMES = new Set(['sort', 'memory', 'pattern', 'number', 'comp', 'seq']); // 칠판 배경을 쓰는 게임

// ═════════════ 1. 분류하기 ═════════════
const SORT = [
  { mode: 'color', k: 2, n: 8, fall: 14, title: '색깔 나누기', rule: '같은 색깔 상자에 넣어요' },
  { mode: 'shape', k: 2, n: 8, fall: 14, title: '모양 나누기', rule: '같은 모양 상자에 넣어요' },
  { mode: 'color', k: 3, n: 10, fall: 13, title: '색깔 3가지', rule: '같은 색깔 상자에 넣어요' },
  { mode: 'shape', k: 3, n: 10, fall: 13, title: '모양 3가지', rule: '같은 모양 상자에 넣어요' },
  { mode: 'color', k: 4, n: 12, fall: 12, title: '색깔 4가지', rule: '같은 색깔 상자에 넣어요' },
  { mode: 'switch', k: 3, n: 12, every: 4, fall: 12, title: '규칙이 바뀌어요', rule: '색깔로 나누다가 모양으로 바뀌어요!' },
  { mode: 'switch', k: 3, n: 14, every: 3, fall: 11, title: '더 자주 바뀌어요', rule: '규칙이 자주 바뀌니 잘 보세요!' },
  { mode: 'both', k: 4, n: 12, fall: 12, title: '색깔 + 모양', rule: '색깔과 모양이 모두 같은 상자에!' },
  { mode: 'both', k: 6, n: 14, fall: 11, title: '상자가 6개', rule: '색깔과 모양이 모두 같은 상자에!' },
  { mode: 'switch', k: 3, n: 16, every: 2, fall: 9, title: '마지막 도전', rule: '규칙이 계속 바뀌어요. 빠르게!' },
].map((s, i) => ({ ...s, no: i + 1 }));
for (let j = 0; j < 10; j++) { // 11~20: 점점 빨라지고, 규칙이 계속 바뀌고, 상자가 많아짐
  const sw = j % 2 === 1;
  SORT.push({ no: 11 + j, mode: sw ? 'switch' : 'both', k: sw ? 3 : (j < 4 ? 4 : 6), n: 16 + j * 2, every: j > 5 ? 1 : 2, fall: Math.max(3.6, 8.5 - j * 0.5),
    title: sw ? '규칙 폭풍 ' + (j + 1) : '색깔+모양 ' + (j + 1), rule: sw ? '규칙이 계속 바뀌어요! 눈을 크게 뜨세요' : '색깔과 모양이 모두 같은 상자에! 아주 빨라요' });
}
SORT.forEach(s => { s.rule = ({ color: '같은 색 상자에 넣으세요', shape: '같은 모양 상자에 넣으세요', both: '색과 모양이 같은 상자에 넣으세요', switch: '규칙이 바뀌어요! 잘 보세요' })[s.mode]; });
function sortBins(S, ruleNow) {
  if (S.mode === 'color') return COLOR_KEYS.slice(0, S.k).map(c => ({ color: c }));
  if (S.mode === 'shape') return SHAPE_KEYS.slice(0, S.k).map(s => ({ shape: s }));
  if (S.mode === 'switch') return ruleNow === 'color' ? COLOR_KEYS.slice(0, 3).map(c => ({ color: c })) : SHAPE_KEYS.map(s => ({ shape: s }));
  const cs = S.k === 4 ? ['red', 'blue'] : ['red', 'blue'], sh = S.k === 4 ? ['circle', 'square'] : SHAPE_KEYS, out = [];
  for (const c of cs) for (const s of sh) out.push({ color: c, shape: s });
  return out;
}
const sortMatch = (b, it) => (b.color === undefined || b.color === it.color) && (b.shape === undefined || b.shape === it.shape);
export function createSortScene(app) {
  const layoutBins = (sc) => { const n = sc.bins.length, bw = Math.min(300, (W - 160) / n - 24), x0 = (W - (n * (bw + 24) - 24)) / 2; sc.bins.forEach((b, i) => { b.x = x0 + i * (bw + 24); b.y = 770; b.w = bw; b.h = 250; }); };
  const beginStage = (sc) => {
    const S = sc.S = SORT[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.correct = 0; sc.cur = null; sc.spawnT = 0.5; sc.ruleNow = S.mode === 'shape' ? 'shape' : 'color'; sc.ruleFlash = 0;
    sc.bins = sortBins(S, sc.ruleNow); layoutBins(sc);
  };
  const spawn = (sc) => {
    const S = sc.S; let color, shape;
    if (S.mode === 'both') { const b = sc.bins[randInt(0, sc.bins.length - 1)]; color = b.color; shape = b.shape; }
    else if (S.mode === 'color') { color = sc.bins[randInt(0, sc.bins.length - 1)].color; shape = SHAPE_KEYS[randInt(0, 2)]; }
    else if (S.mode === 'shape') { shape = sc.bins[randInt(0, sc.bins.length - 1)].shape; color = COLOR_KEYS[randInt(0, 3)]; }
    else { color = COLOR_KEYS[randInt(0, 2)]; shape = SHAPE_KEYS[randInt(0, 2)]; }
    sc.cur = { x: W / 2 + rand(-280, 280), y: 300, vy: (790 - 300) / S.fall, shape, color, held: null, r: 80, pull: 0.3 };
  };
  const ruleText = (sc) => sc.S.mode === 'color' ? '색깔별로 나눠요' : sc.S.mode === 'shape' ? '모양별로 나눠요' : sc.S.mode === 'both' ? '색깔과 모양이 모두 같은 상자에!' : (sc.ruleNow === 'color' ? '지금은 색깔로!' : '지금은 모양으로!');
  const cfg = handGuard(brainCfg({
    board: 'sort', hero: 'chr_sort', heroH: 380, title: '분류하기', titleIcon: 'chr_sort', unit: '분류',
    rules: [['잡기', '물건을 집으세요'], ['놓기', '손을 펴면 상자에 들어가요']],
    init(sc) { resetMotion(); initCommon(sc, SORT.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 분류하기를 모두 클리어')) return;
      const S = sc.S; sc.ruleFlash = Math.max(0, sc.ruleFlash - dt);
      if (!sc.cur) { sc.spawnT -= dt; if (sc.spawnT <= 0) spawn(sc); return; }
      const it = sc.cur;
      if (!it.held) { it.y += it.vy * dt; if (it.y > 820) { sc.cur = null; sc.spawnT = 0.7; loseHeart(sc, '놓쳤어요!'); return; } }
      updateGrab([it], dt, (d) => {
        const bin = sc.bins.find(b => d.x > b.x - 20 && d.x < b.x + b.w + 20 && d.y > b.y - 40);
        if (!bin) return; // 상자 밖에서 놓으면 계속 떨어짐
        if (sortMatch(bin, d)) {
          sc.score += 10; sc.combo++; sc.correct++; sfx.good(); burst(bin.x + bin.w / 2, bin.y, COLOR_CSS[d.color] || '#ffd84a', 24, 600); floatText(bin.x + bin.w / 2, bin.y - 40, '+10', '#fff'); sc.cur = null; sc.spawnT = 0.6;
          if (S.mode === 'switch' && sc.correct % S.every === 0 && sc.correct < S.n) { sc.ruleNow = sc.ruleNow === 'color' ? 'shape' : 'color'; sc.bins = sortBins(S, sc.ruleNow); layoutBins(sc); sc.ruleFlash = 1.8; sfx.tick(); }
          if (sc.correct >= S.n) stageClear(sc);
        } else { sc.cur = null; sc.spawnT = 0.8; loseHeart(sc, '다른 상자예요!'); }
      });
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '남은 ' + Math.max(0, S.n - sc.correct) + '개');
      if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); }
      if (sc.b.mode === 'fight') {
        rr(g, W / 2 - 480, 195, 960, 70, 35); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill(); text(g, ruleText(sc), W / 2, 232, 44, sc.ruleFlash > 0 ? '#ffd43b' : '#fff', 'center');
      }
      for (const b of sc.bins) {
        rr(g, b.x, b.y, b.w, b.h, 40); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
        const cx = b.x + b.w / 2, label = (b.color ? COLOR_NAME[b.color] : '') + (b.color && b.shape ? ' ' : '') + (b.shape ? SHAPE_NAME[b.shape] : '');
        if (b.color && b.shape) token(g, b.shape, b.color, cx, b.y + 100, 120);
        else if (b.color) token(g, 'circle', b.color, cx, b.y + 100, 120);
        else shapeIcon(g, b.shape, cx, b.y + 100, 100, 'rgba(255,255,255,.35)');
        text(g, label, cx, b.y + 205, 34, '#fff', 'center');
      }
      if (sc.cur) { const it = sc.cur; g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 16; g.shadowOffsetY = 8; token(g, it.shape, it.color, it.x, it.y, 160, it.held ? Math.sin(t * 10) * 0.08 : 0); g.restore(); }
      if (sc.ruleFlash > 0) shadowText(g, '규칙이 바뀌었어요!', W / 2, 500, 90, '#ffd43b');
      banner(g, sc, S);
    },
  }));
  const sc = gameShell(app, cfg);
  return sc;
}

// ═════════════ 2. 짝 맞추기 ═════════════
const MEM = [[2, 3.2, '2×2'], [3, 3.2], [4, 3], [5, 3], [6, 2.8], [8, 2.5], [9, 2.2], [10, 2], [12, 1.8], [14, 1.5]]
  .map(([pairs, peek], i) => ({ no: i + 1, pairs, peek, title: pairs * 2 + '장', rule: '같은 그림 두 장을 찾아요 (잠깐 보여 줘요!)', maxMiss: pairs + 3 }));
const MEM_GRID = { 2: [2, 2], 3: [3, 2], 4: [4, 2], 5: [5, 2], 6: [4, 3], 8: [4, 4], 9: [6, 3], 10: [5, 4], 12: [6, 4], 14: [7, 4] };
MEM_GRID[15] = [6, 5]; MEM_GRID[16] = [8, 4]; MEM_GRID[18] = [6, 6];
[[14, 1.3, 10], [14, 1.1, 9], [15, 1.1, 9], [15, 0.9, 8], [16, 0.9, 8], [16, 0.7, 7], [18, 0.7, 7], [18, 0.5, 6], [18, 0.4, 5], [18, 0.3, 4]]
  .forEach(([pairs, peek, maxMiss], j) => MEM.push({ no: 11 + j, pairs, peek, maxMiss, title: pairs * 2 + '장 · 기억력 도전', rule: '아주 잠깐만 보여 줘요! 틀리면 안 돼요' }));
MEM.forEach(s => { s.rule = '같은 그림 두 장을 찾으세요'; });
const FACES = ['obj_apple', 'obj_kiwi', 'obj_orange', 'fruit_strawberry', 'fruit_grape', 'fruit_watermelon', 'fruit_pineapple', 'fruit_blueberry', 'fruit_pomegranate',
  'mon_slime_idle', 'mon_slime2_idle', 'mon_goblin_idle', 'mon_bat_idle', 'mon_ghost_idle', 'mon_spider_idle', 'mon_skeleton_idle', 'mon_lich_idle', 'mon_mimic_idle', 'mon_golem_idle', ...FRIENDS10];
export function createMemoryScene(app) {
  const beginStage = (sc) => {
    const S = sc.S = MEM[sc.stage], [cols, rows] = MEM_GRID[S.pairs], aw = 1600, ah = 790, gap = 22;
    const s = Math.min(220, (aw - (cols - 1) * gap) / cols, (ah - (rows - 1) * gap) / rows), x0 = (W - (cols * s + (cols - 1) * gap)) / 2, y0 = 250 + (ah - (rows * s + (rows - 1) * gap)) / 2;
    const faces = shuffle(FACES.slice()).slice(0, S.pairs), deck = shuffle([...faces, ...faces]);
    sc.cards = deck.map((face, i) => ({ face, x: x0 + (i % cols) * (s + gap), y: y0 + Math.floor(i / cols) * (s + gap), s, up: true, anim: 1, matched: false, dw: 0 }));
    sc.b = { mode: 'intro', t: 2.2 }; sc.peekT = S.peek; sc.miss = 0; sc.pend = []; sc.wrongT = 0; sc.matchedN = 0;
  };
  const flip = (sc, c) => { c.up = true; sfx.tick(); sc.pend.push(c);
    if (sc.pend.length === 2) { const [a, b] = sc.pend; if (a.face === b.face) { a.matched = b.matched = true; sc.matchedN += 2; sc.pend = []; sc.score += 20; sc.combo++; sfx.good(); burst(a.x + a.s / 2, a.y + a.s / 2, '#ffd84a', 16, 500); burst(b.x + b.s / 2, b.y + b.s / 2, '#ffd84a', 16, 500); if (sc.matchedN >= sc.cards.length) stageClear(sc, Math.max(0, sc.S.maxMiss - sc.miss) * 5); }
      else { sc.wrongT = 0.9; sc.miss++; sc.combo = 0; sfx.bad(); if (sc.miss > sc.S.maxMiss) { loseHeart(sc, '틀린 횟수가 너무 많아요! 다시 해요'); if (sc.hearts > 0) beginStage(sc); } } } };
  const cfg = brainCfg({
    board: 'memory', hero: 'chr_memory', heroH: 380, title: '짝 맞추기', titleIcon: 'chr_memory', unit: '짝',
    rules: [['보기', '그림을 잠깐 보여 줘요'], ['터치', '같은 그림 두 장을 찾으세요']],
    init(sc) { initCommon(sc, MEM.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 짝 맞추기를 모두 클리어')) return;
      if (sc.peekT > 0) { sc.peekT -= dt; if (sc.peekT <= 0) sc.cards.forEach(c => { c.up = false; }); }
      for (const c of sc.cards) { const goal = c.up ? 1 : 0; c.anim += (goal - c.anim) * Math.min(1, dt * 10); }
      if (sc.wrongT > 0) { sc.wrongT -= dt; if (sc.wrongT <= 0) { sc.pend.forEach(c => { c.up = false; }); sc.pend = []; } return; }
      if (sc.peekT > 0 || sc.pend.length >= 2) return;
      const hands = input.hands;
      for (const c of sc.cards) {
        if (c.up || c.matched) { c.dw = 0; continue; }
        const over = hands.some(h => h.x > c.x && h.x < c.x + c.s && h.y > c.y && h.y < c.y + c.s), grab = hands.some(h => h.grabDown && h.x > c.x && h.x < c.x + c.s && h.y > c.y && h.y < c.y + c.s);
        c.dw = over ? c.dw + dt : Math.max(0, c.dw - dt * 2);
        if ((c.dw > 0.35 || grab) && sc.pend.length < 2) { c.dw = 0; flip(sc, c); }
      }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, sc.peekT > 0 && sc.b.mode === 'fight' ? '잘 보세요! ' + Math.ceil(sc.peekT) : '실수 ' + sc.miss + ' / ' + S.maxMiss);
      if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); }
      for (const c of sc.cards) {
        const sx = Math.abs(c.anim * 2 - 1), face = c.anim > 0.5, cx = c.x + c.s / 2, cy = c.y + c.s / 2;
        g.save(); g.translate(cx, cy); g.scale(Math.max(0.04, sx), 1); g.translate(-cx, -cy);
        rr(g, c.x, c.y, c.s, c.s, c.s * 0.14);
        if (face) { g.fillStyle = c.matched ? 'rgba(255,248,200,.95)' : '#fff'; g.fill(); g.lineWidth = 6; g.strokeStyle = c.matched ? '#ffd43b' : 'rgba(0,0,0,.25)'; g.stroke(); sprite(g, c.face, cx, cy, c.s * 0.78); }
        else { const gr = g.createLinearGradient(c.x, c.y, c.x, c.y + c.s); gr.addColorStop(0, '#8e7cf0'); gr.addColorStop(1, '#5a47c9'); g.fillStyle = gr; g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(); text(g, '?', cx, cy + 4, c.s * 0.5, 'rgba(255,255,255,.9)', 'center', 900);
          if (c.dw > 0) { g.beginPath(); g.arc(cx, cy, c.s * 0.36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, c.dw / 0.35)); g.lineWidth = 10; g.strokeStyle = '#ffd43b'; g.stroke(); } }
        g.restore();
      }
      banner(g, sc, S);
    },
  });
  return gameShell(app, cfg);
}

// ═════════════ 3. 패턴 이어가기 ═════════════
const PAT = [
  { type: 'color', c: 2, title: '색깔 반복', rule: '빈칸에 올 색깔을 찾아요' }, { type: 'shape', c: 2, title: '모양 반복', rule: '빈칸에 올 모양을 찾아요' },
  { type: 'color', c: 3, title: '색깔 3개 반복', rule: '빈칸에 올 색깔을 찾아요' }, { type: 'shape', c: 3, title: '모양 3개 반복', rule: '빈칸에 올 모양을 찾아요' },
  { type: 'both', c: 3, title: '색깔 + 모양', rule: '색깔과 모양이 모두 맞는 조각을 찾아요' }, { type: 'color', c: 4, title: '색깔 4개 반복', rule: '빈칸에 올 색깔을 찾아요' },
  { type: 'num', kind: 'arith', title: '숫자 규칙', rule: '숫자가 어떻게 변하는지 찾아요' }, { type: 'num', kind: 'arith2', title: '숫자 규칙 2', rule: '더하는 수를 찾아요' },
  { type: 'num', kind: 'geo', title: '곱하고 빼기', rule: '숫자가 어떻게 변하는지 찾아요' }, { type: 'num', kind: 'special', title: '특별한 숫자', rule: '제곱수, 피보나치 같은 규칙이 숨어 있어요' },
].map((s, i) => ({ ...s, no: i + 1, rounds: 3 }));
[['both', 4, '색깔+모양 4개'], ['num', 'diffgrow', '늘어나는 수'], ['both', 5, '색깔+모양 5개'], ['num', 'interleave', '두 줄 숫자'], ['num', 'geo3', '3배씩'], ['num', 'cube', '세제곱 수'], ['num', 'altops', '더하기·곱하기'], ['num', 'sqplus', '제곱수 + 1'], ['num', 'interleave2', '두 줄 숫자 2'], ['num', 'hard', '마지막 도전']]
  .forEach(([type, x, title], j) => PAT.push({ no: 11 + j, type, ...(type === 'both' ? { c: x } : { kind: x }), title, rule: '규칙이 어려워요! 잘 생각해 봐요', rounds: 4 }));
PAT.forEach(s => { s.rule = s.type === 'color' ? '빈칸에 올 색을 놓으세요' : s.type === 'shape' ? '빈칸에 올 모양을 놓으세요' : s.type === 'both' ? '빈칸에 맞는 조각을 놓으세요' : '규칙에 맞는 숫자를 놓으세요'; });
const sameTok = (a, b) => a.k === b.k && (a.k === 'num' ? a.v === b.v : a.shape === b.shape && a.color === b.color);
function makePattern(S) {
  if (S.type === 'num') {
    let seq;
    if (S.kind === 'arith') { const d = randInt(1, 2), a = randInt(1, 6); seq = Array.from({ length: 6 }, (_, i) => a + d * i); }
    else if (S.kind === 'arith2') { const d = [3, 5, 10][randInt(0, 2)], a = randInt(1, 8); seq = Array.from({ length: 6 }, (_, i) => a + d * i); }
    else if (S.kind === 'geo') { if (Math.random() < 0.5) { const a = randInt(1, 3); seq = Array.from({ length: 5 }, (_, i) => a * 2 ** i); } else { const d = randInt(2, 4), a = 30 + randInt(0, 10); seq = Array.from({ length: 6 }, (_, i) => a - d * i); } }
    else if (S.kind === 'diffgrow') { const a = randInt(1, 5); let v = a, d = randInt(1, 2); seq = [v]; for (let i = 0; i < 5; i++) { v += d; d += 1; seq.push(v); } }
    else if (S.kind === 'interleave' || S.kind === 'interleave2') { const a = randInt(1, 6), b = randInt(20, 40), da = S.kind === 'interleave' ? randInt(1, 3) : randInt(2, 5), db = S.kind === 'interleave' ? randInt(1, 3) : randInt(2, 6); seq = Array.from({ length: 7 }, (_, i) => i % 2 === 0 ? a + da * (i / 2) : b - db * ((i - 1) / 2)); }
    else if (S.kind === 'geo3') { const a = randInt(1, 2); seq = Array.from({ length: 5 }, (_, i) => a * 3 ** i); }
    else if (S.kind === 'cube') { seq = [1, 8, 27, 64, 125, 216].slice(0, randInt(5, 6)); }
    else if (S.kind === 'altops') { let v = randInt(1, 3); seq = [v]; for (let i = 0; i < 5; i++) { v = i % 2 === 0 ? v + 3 : v * 2; seq.push(v); } }
    else if (S.kind === 'sqplus') { seq = [1, 2, 3, 4, 5, 6].map(n => n * n + 1); }
    else if (S.kind === 'hard') { const picks = [[2, 6, 12, 20, 30, 42], [1, 2, 4, 7, 11, 16], [3, 6, 11, 18, 27, 38], [1, 3, 7, 15, 31, 63], [2, 5, 10, 17, 26, 37], [1, 2, 6, 24, 120]]; seq = picks[randInt(0, picks.length - 1)].slice(); }
    else { const lists = [[1, 4, 9, 16, 25, 36], [1, 1, 2, 3, 5, 8], [1, 3, 6, 10, 15, 21], [2, 3, 5, 7, 11, 13]]; seq = lists[randInt(0, lists.length - 1)].slice(); }
    const ans = seq[seq.length - 1], shown = seq.slice(0, -1).map(v => ({ k: 'num', v })), set = new Set([ans]);
    const near = [ans + 1, ans - 1, ans + 2, ans - 2, ans + 5, ans * 2].filter(v => v > 0 && v !== ans); shuffle(near);
    for (const v of near) { if (set.size >= 4) break; set.add(v); }
    return { shown, answer: { k: 'num', v: ans }, cands: shuffle([...set].map(v => ({ k: 'num', v }))) };
  }
  const mkTok = (shape, color) => ({ k: 'ct', shape, color });
  let base;
  if (S.type === 'color') { const cs = shuffle(COLOR_KEYS.slice()).slice(0, S.c); base = cs.map(c => mkTok('circle', c)); }
  else if (S.type === 'shape') { const ss = shuffle(SHAPE_KEYS.slice()).slice(0, S.c); base = ss.map(s => mkTok(s, 'purple')); }
  else { const cs = shuffle(COLOR_KEYS.slice()), ss = shuffle(SHAPE_KEYS.slice()); base = Array.from({ length: S.c }, (_, i) => mkTok(ss[i % 3], cs[i % 4])); }
  const shownN = S.c * 2 + randInt(0, S.c - 1), shown = Array.from({ length: shownN }, (_, i) => base[i % S.c]), answer = base[shownN % S.c];
  const pool = S.type === 'color' ? COLOR_KEYS.map(c => mkTok('circle', c)) : S.type === 'shape' ? SHAPE_KEYS.map(s => mkTok(s, 'purple')) : COLOR_KEYS.flatMap(c => SHAPE_KEYS.map(s => mkTok(s, c)));
  const cands = [answer]; for (const p of shuffle(pool.slice())) { if (cands.length >= (S.type === 'both' ? 4 : 3)) break; if (!cands.some(q => sameTok(q, p))) cands.push(p); }
  return { shown, answer, cands: shuffle(cands) };
}
export function createPatternScene(app) {
  const drawTok = (g, tk, x, y, s, rot = 0) => {
    if (tk.k === 'num') { rr(g, x - s / 2, y - s / 2, s, s, s * 0.2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#4d94ff'; g.stroke(); text(g, String(tk.v), x, y + 3, s * (String(tk.v).length > 2 ? 0.4 : 0.52), '#243b6b', 'center', 900); }
    else token(g, tk.shape, tk.color, x, y, s, rot);
  };
  const newRound = (sc) => {
    const S = sc.S, p = makePattern(S), n = p.shown.length + 1, sz = Math.min(150, (W - 260) / n - 18), x0 = (W - (n * (sz + 18) - 18)) / 2 + sz / 2;
    sc.pat = { ...p, sz, slots: p.shown.map((tk, i) => ({ tk, x: x0 + i * (sz + 18), y: 470 })), q: { x: x0 + p.shown.length * (sz + 18), y: 470 } };
    sc.pieces = p.cands.map((tk, i) => { const gap = 270, x = W / 2 + (i - (p.cands.length - 1) / 2) * gap; return { tk, x, y: 830, hx: x, hy: 830, held: null, pull: 0.3, r: 90 }; });
    sc.solved = false; sc.roundT = 0;
  };
  const beginStage = (sc) => { sc.S = PAT[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.round = 0; newRound(sc); };
  const cfg = handGuard(brainCfg({
    board: 'pattern', hero: 'chr_pattern', heroH: 380, title: '패턴 이어가기', titleIcon: 'chr_pattern', unit: '패턴',
    rules: [['보기', '규칙을 찾으세요'], ['집기', '?에 맞는 조각을 놓으세요']],
    init(sc) { resetMotion(); initCommon(sc, PAT.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 패턴 이어가기를 모두 클리어')) return;
      const S = sc.S;
      if (sc.solved) { sc.roundT -= dt; if (sc.roundT <= 0) { sc.round++; if (sc.round >= S.rounds) stageClear(sc); else newRound(sc); } return; }
      for (const p of sc.pieces) if (!p.held && !p.locked) { p.x += (p.hx - p.x) * Math.min(1, dt * 10); p.y += (p.hy - p.y) * Math.min(1, dt * 10); } // 놓친 조각은 제자리로
      updateGrab(sc.pieces, dt, (d) => {
        const q = sc.pat.q;
        if (Math.hypot(d.x - q.x, d.y - q.y) < sc.pat.sz) {
          if (sameTok(d.tk, sc.pat.answer)) { d.locked = true; d.x = q.x; d.y = q.y; sc.solved = true; sc.roundT = 1.0; sc.score += 20; sc.combo++; sfx.good(); burst(q.x, q.y, '#ffd84a', 30, 600); floatText(q.x, q.y - 90, '정답!', '#8ce99a'); }
          else { loseHeart(sc, '아니에요, 다시 생각해 봐요!'); }
        }
      });
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '문제 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds);
      if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); }
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        rr(g, 120, 340, W - 240, 260, 50); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill();
        for (const s of sc.pat.slots) drawTok(g, s.tk, s.x, s.y, sc.pat.sz);
        const q = sc.pat.q; rr(g, q.x - sc.pat.sz / 2, q.y - sc.pat.sz / 2, sc.pat.sz, sc.pat.sz, sc.pat.sz * 0.2); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); g.setLineDash([16, 12]); g.lineWidth = 7; g.strokeStyle = '#ffd43b'; g.stroke(); g.setLineDash([]);
        if (!sc.solved) text(g, '?', q.x, q.y + 6, sc.pat.sz * 0.7, '#ffd43b', 'center', 900);
        text(g, '이 규칙에서 ?에 들어갈 것을 집어서 놓아요', W / 2, 700, 38, 'rgba(255,255,255,.9)', 'center');
        for (const p of sc.pieces) { g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = p.held ? 24 : 10; g.shadowOffsetY = 8; drawTok(g, p.tk, p.x, p.y, sc.pat.sz * 1.05, p.held ? Math.sin(t * 10) * 0.06 : 0); g.restore(); }
      }
      banner(g, sc, S);
    },
  }));
  return gameShell(app, cfg);
}

// ═════════════ 4. 숫자 순서 터치 ═════════════
const NUM = [
  { n: 5, rule: 'asc', title: '1부터 5까지', hint: '1부터 순서대로 터치해요' }, { n: 7, rule: 'asc', title: '1부터 7까지', hint: '1부터 순서대로 터치해요' }, { n: 9, rule: 'asc', title: '1부터 9까지', hint: '1부터 순서대로 터치해요' },
  { n: 7, rule: 'desc', title: '거꾸로 세기', hint: '큰 수부터 거꾸로 터치해요' }, { n: 12, rule: 'asc', title: '1부터 12까지', hint: '1부터 순서대로 터치해요' },
  { n: 10, rule: 'even', title: '짝수만', hint: '짝수만 작은 수부터 터치해요 (홀수는 건드리지 마요)' }, { n: 8, rule: 'odddesc', title: '홀수 거꾸로', hint: '홀수만 큰 수부터 터치해요' },
  { n: 10, rule: 'mult3', title: '3의 배수', hint: '3, 6, 9… 3의 배수만 순서대로 터치해요' }, { n: 16, rule: 'asc', move: 45, title: '움직이는 숫자', hint: '1부터 순서대로! 숫자가 움직여요' },
  { n: 20, rule: 'asc', move: 85, title: '마지막 도전', hint: '1부터 20까지! 숫자가 빨리 움직여요' },
].map((s, i) => ({ ...s, no: i + 1, rule2: s.hint, time: s.n * (3.3 - i * 0.12) + 6 }));
[['asc', 14, 0], ['desc', 12, 0], ['even', 12, 0], ['odd', 12, 0], ['mult4', 8, 0], ['asc', 22, 70], ['odddesc', 10, 60], ['mult3', 10, 90], ['asc', 26, 120], ['asc', 30, 170]]
  .forEach(([rule, n, move], j) => { const i = 10 + j;
    NUM.push({ no: i + 1, n, rule, move, title: ['1부터 14까지', '거꾸로 세기 2', '짝수 2', '홀수만', '4의 배수', '움직이는 숫자 2', '움직이는 홀수', '움직이는 3의 배수', '1부터 26까지', '1부터 30까지'][j],
      hint: ({ asc: '1부터 순서대로 터치해요', desc: '큰 수부터 거꾸로 터치해요', even: '짝수만 작은 수부터 터치해요', odd: '홀수만 작은 수부터 터치해요', odddesc: '홀수만 큰 수부터 터치해요', mult3: '3의 배수만 순서대로 터치해요', mult4: '4, 8, 12… 4의 배수만 터치해요' })[rule] + (move ? ' (숫자가 움직여요)' : ''),
      time: n * Math.max(0.95, 2.1 - j * 0.1) + 6 }); });
NUM.forEach(s => { s.hint = ({ asc: '1부터 순서대로 터치하세요', desc: '큰 수부터 거꾸로 터치하세요', even: '짝수만 터치하세요', odd: '홀수만 터치하세요', odddesc: '홀수만 큰 수부터 터치하세요', mult3: '3의 배수만 터치하세요', mult4: '4의 배수만 터치하세요' })[s.rule] + (s.move ? ' (숫자가 움직여요)' : ''); });
function numSeq(S) {
  const seq = [], decoys = [];
  if (S.rule === 'asc') for (let i = 1; i <= S.n; i++) seq.push(i);
  else if (S.rule === 'desc') for (let i = S.n; i >= 1; i--) seq.push(i);
  else if (S.rule === 'even') { for (let i = 1; i <= S.n * 2; i++) (i % 2 === 0 ? seq : decoys).push(i); }
  else if (S.rule === 'odddesc') { for (let i = S.n * 2; i >= 1; i--) (i % 2 === 1 ? seq : decoys).push(i); decoys.reverse(); }
  else if (S.rule === 'odd') { for (let i = 1; i <= S.n * 2; i++) (i % 2 === 1 ? seq : decoys).push(i); }
  else if (S.rule === 'mult4') { for (let i = 1; i <= S.n * 4; i++) (i % 4 === 0 ? seq : decoys).push(i); }
  else { for (let i = 1; i <= S.n * 3; i++) (i % 3 === 0 ? seq : decoys).push(i); }
  return { seq, decoys: shuffle(decoys.slice()).slice(0, Math.ceil(seq.length * 0.7)) };
}
export function createNumberScene(app) {
  const R = 62;
  const beginStage = (sc) => {
    const S = sc.S = NUM[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; layout(sc);
  };
  const layout = (sc) => {
    const S = sc.S, { seq, decoys } = numSeq(S), all = [...seq.map(v => ({ v, target: true })), ...decoys.map(v => ({ v, target: false }))], pts = [];
    sc.bubbles = all.map(b => {
      let x, y, k = 0; do { x = rand(200, W - 200); y = rand(290, 1000); k++; } while (k < 80 && pts.some(p => Math.hypot(p.x - x, p.y - y) < R * 2.3)); pts.push({ x, y });
      const a = rand(0, 6.28), sp = S.move || 0; return { ...b, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, done: false, dw: 0, wrongDw: 0 };
    });
    sc.seq = seq; sc.idx = 0; sc.tleft = S.time; sc.idleT = 0; sc.mistakes = 0;
  };
  const cfg = brainCfg({
    board: 'number', hero: 'chr_number', heroH: 380, title: '숫자 순서 터치', titleIcon: 'chr_number', unit: '숫자',
    rules: [['터치', '숫자를 순서대로 터치하세요'], ['시간', '시간 안에 끝내세요']],
    init(sc) { initCommon(sc, NUM.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 숫자 순서 터치를 모두 클리어')) return;
      const S = sc.S; sc.tleft -= dt; sc.idleT += dt;
      for (const b of sc.bubbles) if (S.move && !b.done) { b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < 150 || b.x > W - 150) b.vx *= -1; if (b.y < 270 || b.y > 1010) b.vy *= -1; b.x = clamp(b.x, 150, W - 150); b.y = clamp(b.y, 270, 1010); }
      const want = sc.seq[sc.idx], pts = input.hands;
      for (const b of sc.bubbles) {
        if (b.done) continue;
        const over = pts.some(h => Math.hypot(h.x - b.x, h.y - b.y) < R + 12);
        if (b.v === want && b.target) { b.dw = over ? b.dw + dt : 0; if (b.dw > 0.12) { b.done = true; sc.idx++; sc.idleT = 0; sc.score += 10; sc.combo++; sfx.pop(); burst(b.x, b.y, '#ffd84a', 20, 500); floatText(b.x, b.y - 70, '+10', '#fff'); } }
        else { b.wrongDw = over ? b.wrongDw + dt : 0; if (b.wrongDw > 0.45) { b.wrongDw = -1.2; sc.tleft -= 2; sc.combo = 0; sc.mistakes++; sfx.bad(); floatText(b.x, b.y - 70, '-2초', '#ff8a8a'); } if (b.wrongDw < 0) b.wrongDw += dt; }
      }
      if (sc.idx >= sc.seq.length) stageClear(sc, Math.round(Math.max(0, sc.tleft) * 3));
      else if (sc.tleft <= 0) { loseHeart(sc, '시간이 다 됐어요! 다시 해요'); if (sc.hearts > 0) layout(sc); }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '다음: ' + (sc.seq[sc.idx] ?? '완료'));
      if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); }
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        rr(g, W / 2 - 700, 190, 1400, 64, 32); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill(); text(g, S.hint, W / 2, 224, 38, '#fff', 'center');
        const k = clamp(sc.tleft / S.time, 0, 1); rr(g, W / 2 - 500, 262, 1000, 14, 7); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); rr(g, W / 2 - 500, 262, 1000 * k, 14, 7); g.fillStyle = k < 0.25 ? '#ff6b6b' : '#ffd43b'; g.fill();
        const want = sc.seq[sc.idx];
        for (const b of sc.bubbles) {
          if (b.done) continue;
          const isNext = b.v === want && b.target, hint = isNext && sc.idleT > 4;
          g.save(); g.translate(b.x, b.y); const pulse = hint ? 1 + 0.08 * Math.sin(t * 10) : 1; g.scale(pulse, pulse);
          const gr = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.1); const base = b.target ? (b.v % 2 ? ['#ffe27a', '#e0a100'] : ['#9fd2ff', '#2f7bd6']) : ['#cfd6e4', '#7f8aa3'];
          gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, base[0]); gr.addColorStop(1, base[1]);
          g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 14; g.shadowOffsetY = 6; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
          g.lineWidth = hint ? 10 : 5; g.strokeStyle = hint ? '#ff8a3d' : 'rgba(255,255,255,.85)'; g.stroke();
          if (b.dw > 0) { g.beginPath(); g.arc(0, 0, R + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, b.dw / 0.12)); g.lineWidth = 8; g.strokeStyle = '#51cf66'; g.stroke(); }
          text(g, String(b.v), 0, 4, b.v > 9 ? 56 : 66, '#243b6b', 'center', 900); g.restore();
        }
      }
      banner(g, sc, S);
    },
  });
  return gameShell(app, cfg);
}

// 손 움직임을 쓰지 않는 게임은 필요 없지만, 물건 집기용 공통 함수가 쓰는 초기화 자리를 둠
function resetMotion() { /* 분류·패턴은 손 위치만 쓰므로 따로 정리할 상태가 없음 */ }
