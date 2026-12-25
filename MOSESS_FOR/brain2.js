// 두뇌 게임 추가: 그림자 맞추기 / 수 비교·합 만들기 / 순서 기억 (모두 20스테이지, 하트 5개, 스코어보드)
import { W, H, sprite, img, rr, text, shadowText, sfx, burst, floatText, rand, randInt, shuffle, clamp, tone } from './core.js';
import { input } from './hand.js';
import { hud, banner, stageStep, stageClear, loseHeart, initCommon, handGuard, brainCfg, FRIENDS10 } from './brain.js';
import { gameShell } from './touch.js';

const flashRed = (g, sc) => { if (sc.flash > 0) { g.fillStyle = 'rgba(255,60,60,' + sc.flash * 0.5 + ')'; g.fillRect(0, 0, W, H); } };
const handPts = (h) => [[h.x, h.y], ...(h.openX !== undefined ? [[h.openX, h.openY]] : [])];
const near = (cx, cy, r) => input.hands.some(h => handPts(h).some(([px, py]) => Math.hypot(px - cx, py - cy) < r));
const lerp = (a, b, t) => a + (b - a) * t;
const TITLES = (arr, fallback) => (i) => arr[i] || fallback + ' ' + (i + 1);
const MONS = ['slime', 'slime2', 'goblin', 'skeleton', 'bat', 'spider', 'ghost', 'lich', 'mimic', 'golem'].map(m => 'mon_' + m + '_idle');
const FRUITS = ['obj_apple', 'obj_kiwi', 'obj_orange', 'fruit_strawberry', 'fruit_grape', 'fruit_watermelon', 'fruit_pineapple', 'fruit_blueberry', 'fruit_pomegranate'];

// 손으로 물건 집어 옮기기 (그림자 맞추기용). 주먹을 쥔 채 가까이 가면 집히고, 펴면 놓음
function grabItems(items, dt, onDrop) {
  for (const h of input.hands) if (h.grab && !items.some(q => q.held === h.id)) {
    let best = null, bd = 150;
    for (const it of items) { if (it.held || it.locked) continue; const d = Math.min(Math.hypot(it.x - h.openX, it.y - h.openY), Math.hypot(it.x - h.x, it.y - h.y)); if (d < bd) { bd = d; best = it; } }
    if (best) { best.held = h.id; best.offx = best.x - h.x; best.offy = best.y - h.y; sfx.grab(); }
  }
  for (const it of items) {
    if (!it.held) continue;
    const h = input.hands.find(q => q.id === it.held);
    if (!h || !h.grab) { it.held = null; sfx.drop(); onDrop(it); continue; }
    it.x += (h.x + it.offx * 0.3 - it.x) * Math.min(1, dt * 22); it.y += (h.y + it.offy * 0.3 - it.y) * Math.min(1, dt * 22);
  }
}
// 손을 올려 두면 선택되는 칸 (hover 시간 기준). 처음부터 손이 올려져 있던 칸은 한 번 떠난 뒤에만 선택됨
// area: 반지름(숫자) 또는 칸마다 정하는 함수 (c) => 반지름 | { w, h } (사각형 칸 전체를 인식)
// 마우스 모드에서는 칸 위에서 클릭하면 바로 선택됨
const inRect = (cx, cy, w, h) => input.hands.some(q => handPts(q).some(([px, py]) => Math.abs(px - cx) <= w / 2 && Math.abs(py - cy) <= h / 2));
function hoverPick(cells, dt, need, getXY, area) {
  let picked = null;
  for (const c of cells) {
    const [x, y] = getXY(c), a = typeof area === 'function' ? area(c) : area;
    const inside = typeof a === 'number' ? near(x, y, a) : inRect(x, y, a.w, a.h);
    const click = input.mode === 'mouse' && input.hands.some(q => q.grabDown);
    if (inside && click && !picked) { picked = c; c.hv = 0; c.away = 0; c.awayT = 0; continue; }
    if (inside) { c.hv = (c.hv || 0) + dt; if ((c.away ?? 1) > 0.25 && c.hv >= need && !picked) { picked = c; c.hv = 0; c.away = 0; } c.awayT = 0; }
    else { c.hv = 0; c.awayT = (c.awayT || 0) + dt; c.away = c.awayT; }
  }
  return picked;
}

// ═════════════ 1. 그림자 맞추기 ═════════════
// 세 가지 문제가 차례로 나옴
//  match   (1~4)  : 까만 그림자를 보고, 같은 그림을 끌어다 그림자에 놓기 (예전 방식)
//  pick    (5~12) : 그림을 보고, 진짜 그림자를 찾아 그림에 놓기. 가짜 그림자 = 좌우 뒤집힘 · 홀쭉/납작 · 한 조각 없음 · 닮은 다른 친구
//  overlap (13~20): 그림자 2~4개가 겹쳐 있음. 그 속에 숨은 그림을 모두 찾아 넣기
const SHADOW = Array.from({ length: 20 }, (_, i) => {
  const type = i < 4 ? 'match' : i < 12 ? 'pick' : 'overlap';
  const s = { no: i + 1, type, rounds: type === 'overlap' ? 2 : 3 };
  if (type === 'match') Object.assign(s, { k: [3, 4, 4, 5][i], similar: i >= 2 });
  if (type === 'pick') { const p = i - 4; Object.assign(s, { opts: p < 4 ? 4 : 5, tricks: p < 2 ? 1 : p < 5 ? 2 : 3, squash: p < 4 ? 0.7 : 0.8, rot: p >= 6 ? 0.3 : 0 }); }
  if (type === 'overlap') { const o = i - 12; Object.assign(s, { hide: o < 3 ? 2 : o < 6 ? 3 : 4, extra: o < 3 ? 3 : 4, alpha: o < 6 ? 0.78 : 1, similar: o >= 2 }); }
  s.title = type === 'match' ? ['누구의 그림자?', '조금 더 많이', '닮은 친구들', '헷갈리는 친구들'][i] : type === 'pick' ? ['진짜 그림자 찾기', '가짜 그림자 조심', '뒤집힌 그림자', '찌그러진 그림자', '조각난 그림자', '헷갈리는 그림자', '돌아간 그림자', '그림자 탐정'][i - 4] : '겹친 그림자 ' + (i - 11);
  s.rule = type === 'match' ? '같은 그림을 그림자에 놓으세요' : type === 'pick' ? '그림에 맞는 진짜 그림자를 그림 위에 놓으세요' : '그림자 속에 숨은 그림을 모두 찾아 넣으세요';
  return s;
});
const silCache = {}, maskCache = {};
function silhouette(name) {
  if (silCache[name]) return silCache[name];
  const base = img(name); if (!base) return null;
  const c = document.createElement('canvas'); c.width = base.naturalWidth; c.height = base.naturalHeight; const x = c.getContext('2d');
  x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0a0f2c'; x.fillRect(0, 0, c.width, c.height);
  return (silCache[name] = c);
}
// 64x64 모양 지도: 좌우가 얼마나 다른지(뒤집기 가짜를 써도 되는지), 조각을 떼어 낼 가장자리 점을 찾는 데 씀
function maskOf(name) {
  if (maskCache[name]) return maskCache[name];
  const base = img(name); if (!base) return null;
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.drawImage(base, 0, 0, N, N); let d; try { d = x.getImageData(0, 0, N, N).data; } catch (e) { return null; }
  const on = (px, py) => d[(py * N + px) * 4 + 3] > 100;
  let cnt = 0, diff = 0, cx = 0, cy = 0; const edge = [];
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    if (!on(px, py)) continue; cnt++; cx += px; cy += py; if (!on(N - 1 - px, py)) diff++;
    if (px === 0 || py === 0 || px === N - 1 || py === N - 1 || !on(px - 1, py) || !on(px + 1, py) || !on(px, py - 1) || !on(px, py + 1)) edge.push([px / N, py / N]);
  }
  cx /= Math.max(1, cnt); cy /= Math.max(1, cnt);
  // 조각을 떼어 낼 후보: 무게중심에서 먼 가장자리 점 (귀·꼬리·손 같은 튀어나온 곳)
  edge.sort((a, b) => Math.hypot(b[0] - cx / N, b[1] - cy / N) - Math.hypot(a[0] - cx / N, a[1] - cy / N));
  return (maskCache[name] = { asym: diff / Math.max(1, cnt), tips: edge.slice(0, Math.max(1, Math.floor(edge.length * 0.15))) });
}
// 그림자 한 개 그리기. v = { flip, sx, sy, cut: [nx, ny], rot }
function drawSil(g, name, x, y, h, v = {}, alpha = 1) {
  const sil = silhouette(name), base = img(name); if (!sil || !base) return;
  const w = base.naturalWidth * h / base.naturalHeight;
  g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(v.rot || 0); g.scale((v.flip ? -1 : 1) * (v.sx || 1), v.sy || 1);
  if (v.cut) { // 한 조각 없는 그림자: 임시 캔버스에서 동그랗게 지움
    const c = document.createElement('canvas'); c.width = sil.width; c.height = sil.height; const cx = c.getContext('2d');
    cx.drawImage(sil, 0, 0); cx.globalCompositeOperation = 'destination-out'; cx.beginPath(); cx.arc(v.cut[0] * c.width, v.cut[1] * c.height, Math.max(c.width, c.height) * 0.2, 0, 7); cx.fill();
    g.drawImage(c, -w / 2, -h / 2, w, h);
  } else g.drawImage(sil, -w / 2, -h / 2, w, h);
  g.restore();
}
const catOf = (nm) => [FRIENDS10, MONS, FRUITS].find(c => c.includes(nm)) || FRIENDS10;
export function createShadowScene(app) {
  const layout = (sc, list) => { const n = list.length, gap = Math.min(250, 1600 / n); sc.pSize = Math.min(200, gap * 0.92); return list.map((p, i) => { const x = W / 2 + (i - (n - 1) / 2) * gap; return { ...p, x, y: 890, hx: x, hy: 890, held: null }; }); };
  const newRound = (sc) => {
    const S = sc.S; sc.solved = false; sc.rT = 0; sc.found = [];
    if (S.type === 'match') {
      const cat = [FRIENDS10, MONS, FRUITS][randInt(0, 2)], pool = S.similar ? cat : [...FRIENDS10, ...MONS, ...FRUITS];
      const picks = shuffle(pool.slice()).slice(0, S.k); sc.answer = picks[randInt(0, picks.length - 1)];
      sc.pieces = layout(sc, picks.map(nm => ({ nm, ok: nm === sc.answer })));
    } else if (S.type === 'pick') {
      const cat = [FRIENDS10, MONS, FRUITS][randInt(0, 2)]; sc.answer = cat[randInt(0, cat.length - 1)];
      const m = maskOf(sc.answer), rot = S.rot ? rand(-S.rot, S.rot) : 0; sc.rotA = rot;
      const tricks = [];
      if (m && m.asym > 0.12) tricks.push({ flip: true });
      tricks.push(Math.random() < 0.5 ? { sx: S.squash } : { sy: S.squash });
      if (m && m.tips.length) tricks.push({ cut: m.tips[randInt(0, m.tips.length - 1)] });
      const fakes = shuffle(tricks).slice(0, S.tricks).map(v => ({ nm: sc.answer, v: { ...v, rot } }));
      const others = shuffle(cat.filter(n => n !== sc.answer)).slice(0, S.opts - 1 - fakes.length).map(nm => ({ nm, v: { rot } }));
      sc.pieces = layout(sc, shuffle([{ nm: sc.answer, v: { rot }, ok: true }, ...fakes, ...others]));
    } else {
      const cat = S.similar ? [FRIENDS10, MONS, FRUITS][randInt(0, 2)] : null, pool = cat || [...FRIENDS10, ...MONS, ...FRUITS];
      const all = shuffle(pool.slice()).slice(0, S.hide + S.extra); sc.hidden = all.slice(0, S.hide);
      const spots = [[-120, -50], [120, 40], [-30, 70], [60, -80]];
      sc.place = sc.hidden.map((nm, i) => ({ nm, dx: spots[i][0] + rand(-25, 25), dy: spots[i][1] + rand(-20, 20), rot: rand(-0.25, 0.25) }));
      sc.pieces = layout(sc, shuffle(all.map(nm => ({ nm, ok: sc.hidden.includes(nm) }))));
    }
  };
  const beginStage = (sc) => { sc.S = SHADOW[sc.stage]; sc.b = { mode: 'intro', t: 2.6 }; sc.round = 0; newRound(sc); };
  const BX = W / 2, BY = 470; // 가운데 상자 (그림자 / 그림이 놓이는 곳)
  const cfg = handGuard(brainCfg({
    board: 'shadow', hero: 'chr_shadow', heroH: 380, title: '그림자 맞추기', titleIcon: 'chr_shadow', unit: '그림자',
    rules: [['보기', '그림과 그림자를 잘 비교해요'], ['놓기', '맞는 것을 가운데에 놓아요'], ['조심', '뒤집힌 · 찌그러진 가짜 그림자!']],
    init(sc) { initCommon(sc, SHADOW.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 그림자 맞추기를 모두 클리어')) return;
      const S = sc.S;
      if (sc.solved) { sc.rT -= dt; if (sc.rT <= 0) { sc.round++; if (sc.round >= S.rounds) stageClear(sc); else newRound(sc); } return; }
      for (const p of sc.pieces) if (!p.held && !p.locked) { p.x += (p.hx - p.x) * Math.min(1, dt * 10); p.y += (p.hy - p.y) * Math.min(1, dt * 10); }
      grabItems(sc.pieces, dt, (d) => {
        if (Math.hypot(d.x - BX, d.y - BY) > 230) return;
        if (!d.ok) { loseHeart(sc, S.type === 'pick' ? (d.nm === sc.answer ? '모양이 조금 달라요!' : '다른 친구의 그림자예요!') : '그림자 속에 없어요!'); return; }
        d.locked = true; sc.combo++; sfx.good();
        if (S.type === 'overlap') {
          sc.found.push(d.nm); sc.score += 15; floatText(BX, 270, '찾았다! ' + sc.found.length + ' / ' + sc.hidden.length, '#8ce99a'); burst(d.x, d.y, '#ffd84a', 16, 400);
          if (sc.found.length >= sc.hidden.length) { sc.solved = true; sc.rT = 1.3; sc.score += 20; burst(BX, BY, '#ffd84a', 30, 600); }
        } else { d.x = BX; d.y = BY; sc.solved = true; sc.rT = 1.1; sc.score += 20; burst(BX, BY, '#ffd84a', 30, 600); floatText(BX, 270, '정답!', '#8ce99a'); }
      });
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, '문제 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        rr(g, BX - 280, 210, 560, 520, 60); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.setLineDash([18, 12]); g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke(); g.setLineDash([]);
        let ask = '';
        if (S.type === 'match') { // 그림자 보여 주기 → 정답이면 그림으로
          if (sc.solved) sprite(g, sc.answer, BX, BY, 400); else drawSil(g, sc.answer, BX, BY, 400);
          ask = '이 그림자는 누구일까요?';
        } else if (S.type === 'pick') { // 그림 보여 주기 → 정답이면 그림자가 그 위에 겹침
          sprite(g, sc.answer, BX, BY, 400, { rot: sc.rotA || 0 });
          ask = '이 그림의 진짜 그림자는? (가짜 조심!)';
        } else { // 겹친 그림자. 찾은 것은 색깔 그림으로 바뀜
          for (const p of sc.place) { if (sc.found.includes(p.nm)) continue; drawSil(g, p.nm, BX + p.dx, BY + p.dy, 300, { rot: p.rot }, S.alpha); }
          for (const p of sc.place) if (sc.found.includes(p.nm)) sprite(g, p.nm, BX + p.dx, BY + p.dy, 300, { rot: p.rot });
          ask = '그림자 속에 숨은 그림을 모두 찾아요 (' + sc.found.length + ' / ' + sc.hidden.length + ')';
        }
        text(g, ask, W / 2, 758, 36, 'rgba(255,255,255,.9)', 'center');
        for (const p of sc.pieces) {
          if (p.locked && S.type === 'overlap') continue; // 찾은 것은 상자 속 그림으로 보여 줌
          g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = p.held ? 26 : 10; g.shadowOffsetY = 8;
          const wob = p.held ? Math.sin(t * 10) * 0.06 : 0;
          if (S.type === 'pick') { if (!(p.locked && sc.solved)) { rr(g, p.x - sc.pSize / 2 - 8, p.y - sc.pSize / 2 - 8, sc.pSize + 16, sc.pSize + 16, 24); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); } g.shadowColor = 'transparent'; drawSil(g, p.nm, p.x, p.y, sc.pSize, { ...p.v, rot: (p.v.rot || 0) + wob }, p.locked ? 0.75 : 1); }
          else sprite(g, p.nm, p.x, p.y, sc.pSize, { rot: wob });
          g.restore();
        }
      }
      banner(g, sc, S);
    },
  }));
  return gameShell(app, cfg);
}

// ═════════════ 3. 수 비교 · 합 만들기 ═════════════ (홀수 스테이지: 수 비교 / 짝수 스테이지: 합 만들기)
const SUMT = [10, 10, 10, 15, 15, 20, 20, 50, 50, 100];
const COMP = Array.from({ length: 20 }, (_, i) => {
  const L = Math.floor(i / 2), sum = i % 2 === 1;
  return { no: i + 1, L, sum, rounds: 5 + Math.floor(L / 3), pairs: 2 + Math.floor(L / 3), T: SUMT[L], decoys: 2 + L, limit: Math.max(3.5, 10 - L * 0.6), sumTime: Math.max(22, 50 - L * 3),
    title: sum ? '합이 ' + SUMT[L] + ' 되게!' : ['어느 쪽이 많을까', '숫자 비교', '덧셈 비교', '곱셈 비교', '큰 식 비교'][Math.floor(L / 2)] + (L % 2 ? ' 2' : ''),
    rule: sum ? '두 카드를 골라 합이 ' + SUMT[L] + '이 되게 해요' : L < 2 ? '사과가 더 많은 쪽을 터치해요' : L < 4 ? '더 큰 수 쪽을 터치해요 (같으면 가운데)' : '계산해서 더 큰 쪽을 터치해요 (같으면 가운데)' };
});
function cmpProblem(L) {
  const a = (lo, hi) => randInt(lo, hi);
  let le, re, lv, rv, apples = false;
  if (L < 2) { apples = true; lv = a(1, 4 + L * 3); do { rv = a(1, 4 + L * 3); } while (rv === lv); le = String(lv); re = String(rv); }
  else if (L < 4) { lv = a(5, 20 + L * 15); rv = Math.random() < 0.2 ? lv : a(5, 20 + L * 15); le = String(lv); re = String(rv); }
  else if (L < 6) { const [p, q, r, s] = [a(2, 20), a(2, 20), a(2, 20), a(2, 20)]; lv = p + q; rv = r + s; le = p + ' + ' + q; re = r + ' + ' + s; }
  else if (L < 8) { const [p, q, r, s] = [a(2, 9), a(2, 9), a(5, 30), a(5, 30)]; lv = p * q; rv = r + s; le = p + ' × ' + q; re = r + ' + ' + s; }
  else { const [p, q, r, s, u, v] = [a(2, 9), a(2, 9), a(1, 20), a(2, 9), a(2, 9), a(1, 20)]; lv = p * q + r; rv = s * u + v; le = p + ' × ' + q + ' + ' + r; re = s + ' × ' + u + ' + ' + v; }
  if (!apples && L >= 4 && Math.abs(lv - rv) > 12 && Math.random() < 0.5) { /* 가끔 비슷한 값으로: 이미 랜덤이므로 그대로 둠 */ }
  return { le, re, lv, rv, apples, same: lv === rv, ans: lv > rv ? 'L' : lv < rv ? 'R' : 'S' };
}
COMP.forEach(s => { s.rule = s.sum ? '합이 ' + s.T + '이 되는 두 카드를 고르세요' : s.L < 2 ? '사과가 많은 쪽을 터치하세요' : '더 큰 쪽을 터치하세요'; });
export function createCompareScene(app) {
  const newCmp = (sc) => { sc.p = cmpProblem(sc.S.L); sc.tl = sc.S.limit; sc.res = 0; sc.targets = [{ k: 'L', x: 520, y: 600, away: 0 }, { k: 'R', x: 1400, y: 600, away: 0 }, ...(sc.S.L >= 2 ? [{ k: 'S', x: W / 2, y: 900, away: 0 }] : [])]; }; // away: 0 → 손이 이미 올라가 있던 칸은 한 번 떠나야 선택됨 (다음 문제가 저절로 골라지지 않게)
  const newSum = (sc) => {
    const S = sc.S, pairs = [], nums = [];
    for (let i = 0; i < S.pairs; i++) { const a = randInt(1, S.T - 1); nums.push(a, S.T - a); }
    for (let i = 0; i < S.decoys; i++) nums.push(randInt(1, S.T - 1));
    const list = shuffle(nums), cols = Math.min(5, Math.ceil(Math.sqrt(list.length * 1.6))), rows = Math.ceil(list.length / cols), cw = 260, ch = Math.min(180, 640 / rows);
    sc.cards = list.map((v, k) => ({ v, x: W / 2 - (cols - 1) * cw / 2 + (k % cols) * cw, y: 330 + ch / 2 + Math.floor(k / cols) * ch + 20, w: 210, h: ch * 0.82, sel: false, done: false, hv: 0, away: 0 }));
    sc.found = 0; sc.tl = S.sumTime; sc.sel = [];
  };
  const beginStage = (sc) => { const S = sc.S = COMP[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; sc.round = 0; if (S.sum) newSum(sc); else newCmp(sc); };
  const cfg = brainCfg({
    board: 'comp', hero: 'chr_comp', heroH: 380, title: '수 비교 · 합 만들기', titleIcon: 'chr_comp', unit: '계산',
    rules: [['비교', '더 큰 쪽을 터치하세요'], ['합', '두 카드로 합을 만드세요']],
    init(sc) { initCommon(sc, COMP.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 수 비교 · 합 만들기를 모두 클리어')) return;
      const S = sc.S;
      if (!S.sum) {
        if (sc.res > 0) { sc.res -= dt; if (sc.res <= 0) { sc.round++; if (sc.round >= S.rounds) stageClear(sc); else newCmp(sc); } return; }
        sc.tl -= dt; const c = hoverPick(sc.targets, dt, 0.5, (q) => [q.x, q.y], (q) => q.k === 'S' ? { w: 440, h: 140 } : { w: 760, h: 460 }); // 그려진 칸 전체 (아래 '같아요' 칸과 안 겹치게 높이는 조금 줄임)
        if (c) {
          if (c.k === sc.p.ans) { sc.score += 10 + Math.round(clamp(sc.tl / S.limit, 0, 1) * 10); sc.combo++; sfx.good(); burst(c.x, c.y, '#8ce99a', 24, 600); sc.res = 0.9; sc.pick = c.k; }
          else { loseHeart(sc, '다시 생각해 봐요!'); sc.pickWrong = c.k; }
        } else if (sc.tl <= 0) { loseHeart(sc, '시간이 다 됐어요!'); sc.res = 0.9; sc.pick = sc.p.ans; }
      } else {
        sc.tl -= dt;
        const c = hoverPick(sc.cards.filter(q => !q.done), dt, 0.4, (q) => [q.x, q.y], (q) => ({ w: q.w, h: q.h })); // 카드 전체
        if (c && !c.sel) { c.sel = true; sc.sel.push(c); sfx.tick();
          if (sc.sel.length === 2) { const [a, b] = sc.sel; sc.sel = [];
            if (a.v + b.v === S.T) { a.done = b.done = true; sc.found++; sc.score += 20; sc.combo++; sfx.good(); burst(a.x, a.y, '#ffd84a', 16, 500); burst(b.x, b.y, '#ffd84a', 16, 500); if (sc.found >= S.pairs) stageClear(sc, Math.round(sc.tl)); }
            else { a.sel = b.sel = false; loseHeart(sc, a.v + ' + ' + b.v + ' = ' + (a.v + b.v) + ' 이에요'); } } }
        if (sc.tl <= 0 && sc.found < S.pairs) { loseHeart(sc, '시간이 다 됐어요! 다시 해요'); if (sc.hearts > 0) beginStage(sc); }
      }
    },
    draw(g, sc, t) {
      const S = sc.S; flashRed(g, sc);
      if (!S.sum) hud(g, sc, S, '문제 ' + Math.min(sc.round + 1, S.rounds) + ' / ' + S.rounds); else hud(g, sc, S, '찾은 짝 ' + sc.found + ' / ' + S.pairs + ' · 목표 합 ' + S.T);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') {
        const k = clamp(sc.tl / (S.sum ? S.sumTime : S.limit), 0, 1); rr(g, W / 2 - 400, 190, 800, 14, 7); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(); rr(g, W / 2 - 400, 190, 800 * k, 14, 7); g.fillStyle = k < 0.25 ? '#ff6b6b' : '#ffd43b'; g.fill();
        if (!S.sum) {
          for (const tg of sc.targets) {
            if (tg.k === 'S') { rr(g, tg.x - 220, tg.y - 70, 440, 140, 70); g.fillStyle = sc.pick === 'S' ? '#2f9e44' : '#495bd6'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); text(g, '같아요', tg.x, tg.y + 6, 64, '#fff', 'center', 900); if (tg.hv > 0) { rr(g, tg.x - 200, tg.y + 56, 400 * Math.min(1, tg.hv / 0.5), 10, 5); g.fillStyle = '#ffd43b'; g.fill(); } continue; }
            rr(g, tg.x - 380, tg.y - 250, 760, 500, 60); g.fillStyle = sc.pick === tg.k ? 'rgba(81,207,102,.45)' : 'rgba(255,255,255,.2)'; g.fill(); g.lineWidth = 8; g.strokeStyle = tg.hv > 0 ? '#ffd43b' : 'rgba(255,255,255,.7)'; g.stroke();
            const ex = tg.k === 'L' ? sc.p.le : sc.p.re, v = tg.k === 'L' ? sc.p.lv : sc.p.rv;
            if (sc.p.apples) for (let q = 0; q < v; q++) sprite(g, 'obj_apple', tg.x - 270 + (q % 5) * 120 + (v <= 5 ? 0 : 0), tg.y - 90 + Math.floor(q / 5) * 130, 110);
            else text(g, ex, tg.x, tg.y + 20, ex.length > 8 ? 76 : 100, '#fff', 'center', 900);
            if (tg.hv > 0) { rr(g, tg.x - 300, tg.y + 215, 600 * Math.min(1, tg.hv / 0.5), 12, 6); g.fillStyle = '#ffd43b'; g.fill(); }
          }
          text(g, sc.p.apples ? '사과가 더 많은 쪽!' : '더 큰 쪽!', W / 2, 330, 48, '#ffe066', 'center');
        } else {
          text(g, '두 카드의 합이 ' + S.T + ' 이 되게!', W / 2, 270, 48, '#ffe066', 'center');
          for (const c of sc.cards) {
            if (c.done) continue; rr(g, c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 30); g.fillStyle = c.sel ? '#ffd43b' : 'rgba(255,255,255,.92)'; g.fill(); g.lineWidth = 6; g.strokeStyle = c.sel ? '#ff9f1a' : '#4d94ff'; g.stroke();
            text(g, String(c.v), c.x, c.y + 6, Math.min(90, c.h * 0.65), '#243b6b', 'center', 900);
            if (c.hv > 0) { g.beginPath(); g.arc(c.x, c.y, c.h * 0.55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, c.hv / 0.4)); g.lineWidth = 8; g.strokeStyle = '#51cf66'; g.stroke(); }
          }
        }
      }
      banner(g, sc, S);
    },
  });
  return gameShell(app, cfg);
}

// ═════════════ 4. 순서 기억 ═════════════
const SEQ = Array.from({ length: 20 }, (_, i) => ({
  no: i + 1, pads: i < 3 ? 4 : i < 8 ? 6 : 9, len: 3 + Math.floor(i * 0.55), gap: Math.max(0.32, 0.85 - i * 0.03),
  title: TITLES(['순서를 기억해요', '조금 더 길게', '조금 더 길게', '칸이 늘었어요'], '순서 도전')(i), rule: '친구들이 반짝이는 순서를 잘 보고 똑같이 터치해요',
}));
SEQ.forEach(s => { s.rule = '반짝이는 순서대로 터치하세요'; });
const PADCOL = ['#ff6b6b', '#4d94ff', '#ffd43b', '#51cf66', '#b57bff', '#ff922b', '#22b8cf', '#f06595', '#94d82d'];
const PADHZ = [262, 294, 330, 349, 392, 440, 494, 523, 587];
export function createSeqScene(app) {
  const layout = (sc) => {
    const n = sc.S.pads, cols = n === 4 ? 2 : 3, rows = Math.ceil(n / cols), s = n === 4 ? 300 : n === 6 ? 270 : 220, gap = 36;
    sc.padList = Array.from({ length: n }, (_, k) => ({ k, x: W / 2 - (cols - 1) * (s + gap) / 2 + (k % cols) * (s + gap), y: 300 + s / 2 + 60 + Math.floor(k / cols) * (s + gap) - (rows === 3 ? 20 : 0), s, lit: 0, hv: 0, away: 1 }));
  };
  const makeSeq = (sc) => { sc.seq = []; for (let i = 0; i < sc.S.len; i++) { let k; do { k = randInt(0, sc.S.pads - 1); } while (sc.S.pads > 2 && i > 0 && k === sc.seq[i - 1]); sc.seq.push(k); } };
  const startShow = (sc) => { sc.state = 'show'; sc.si = 0; sc.st = 1.0; sc.idx = 0; sc.padList.forEach(p => { p.lit = 0; }); };
  const light = (sc, k, len = 0.4) => { const p = sc.padList[k]; p.lit = len; tone(PADHZ[k], 0, Math.min(0.35, len), 'triangle', 0.22); };
  const beginStage = (sc) => { sc.S = SEQ[sc.stage]; sc.b = { mode: 'intro', t: 2.4 }; layout(sc); makeSeq(sc); startShow(sc); };
  const cfg = brainCfg({
    board: 'seq', hero: 'chr_seq', heroH: 380, title: '순서 기억', titleIcon: 'chr_seq', unit: '순서',
    rules: [['보기', '반짝이는 순서를 보세요'], ['터치', '같은 순서로 터치하세요']],
    init(sc) { initCommon(sc, SEQ.length); beginStage(sc); },
    step(sc, dt) {
      if (stageStep(sc, dt, beginStage, '대단해요! 순서 기억을 모두 클리어')) return;
      const S = sc.S; for (const p of sc.padList) p.lit = Math.max(0, p.lit - dt);
      if (sc.state === 'show') {
        sc.st -= dt;
        if (sc.st <= 0) { if (sc.si >= sc.seq.length) { sc.state = 'input'; sc.idx = 0; for (const p of sc.padList) { p.away = 0; p.hv = 0; } } else { light(sc, sc.seq[sc.si], Math.max(0.28, S.gap * 0.7)); sc.si++; sc.st = S.gap; } }
        return;
      }
      const p = hoverPick(sc.padList, dt, 0.18, (q) => [q.x, q.y], 120);
      if (p) {
        if (p.k === sc.seq[sc.idx]) { light(sc, p.k, 0.3); sc.idx++; sc.score += 5; if (sc.idx >= sc.seq.length) stageClear(sc, S.len * 3); }
        else { loseHeart(sc, '순서가 달라요! 다시 보여 줄게요'); if (sc.hearts > 0) startShow(sc); }
      }
    },
    draw(g, sc, t) {
      const S = sc.S; hud(g, sc, S, sc.state === 'show' ? '잘 보세요!' : '따라 해요  ' + sc.idx + ' / ' + sc.seq.length); flashRed(g, sc);
      if (sc.b.mode === 'fight' || sc.b.mode === 'clear') for (const p of sc.padList) {
        const on = p.lit > 0; g.save(); if (on) { g.shadowColor = PADCOL[p.k]; g.shadowBlur = 60; }
        rr(g, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s, 50); g.fillStyle = on ? PADCOL[p.k] : PADCOL[p.k] + '55'; g.fill(); g.lineWidth = on ? 12 : 6; g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.6)'; g.stroke(); g.restore();
        sprite(g, FRIENDS10[p.k], p.x, p.y, p.s * (on ? 0.92 : 0.8)); if (p.hv > 0 && sc.state === 'input') { g.beginPath(); g.arc(p.x, p.y, p.s * 0.55, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.hv / 0.18)); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke(); }
      }
      banner(g, sc, S);
    },
  });
  return gameShell(app, cfg);
}
