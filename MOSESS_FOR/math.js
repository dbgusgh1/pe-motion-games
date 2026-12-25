// 사과 마을: 손으로 사과를 집어 옮기며 덧셈·뺄셈·곱셈·나눗셈을 몸으로 이해하는 게임
import { W, H, textW, img, sprite, spriteBurst, mascot, rr, text, shadowText, sfx, burst, floatText, star, rand, randInt, shuffle, clamp } from './core.js';
import { input } from './hand.js';
import { setBodyMode } from './body.js';
import { Button, updateButtons, drawButton } from './ui.js';

const R = 46; // 사과 반지름
const FRIENDS = ['friend_1', 'friend_2', 'friend_3', 'friend_4', 'friend_5', 'friend_6', 'friend_7', 'friend_8', 'friend_9', 'friend_10']; // 나눠 받는 친구들 (최대 5명)
const ROUNDS = 8;
const FRUITS = [{ key: 'apple', name: '사과', h: 112, slices: ['obj_apple_half', 'obj_apple_slice', 'obj_apple_wedge'] },
  { key: 'kiwi', name: '키위', h: 100, slices: ['obj_kiwi_half', 'obj_kiwi_slice'] },
  { key: 'orange', name: '귤', h: 104, slices: ['obj_orange_slice', 'obj_orange_slice'] }];

function makeProblem(kind, r) {
  const lv = Math.min(r, 6);
  if (kind === 'mix') kind = ['add', 'sub', 'mul', 'div'][r % 4];
  if (kind === 'add') { const a = randInt(1, 3 + Math.ceil(lv / 2)), b = randInt(1, 3 + Math.ceil(lv / 2)); return { kind, a, b, ans: a + b, prompt: `${a} + ${b} = ?`, hint: '모두 가운데 바구니에 담아요!' }; }
  if (kind === 'sub') { const n = randInt(3, 6 + Math.ceil(lv / 2)), m = randInt(1, n - 1); return { kind, n, m, ans: n - m, prompt: `${n} − ${m} = ?`, hint: `${m}개를 오른쪽 접시로 옮겨요!` }; }
  if (kind === 'mul') { const k = randInt(2, 3 + Math.floor(lv / 3)), b = randInt(2, 3 + Math.floor(lv / 2)); return { kind, k, b, ans: k * b, prompt: `${k} × ${b} = ?`, hint: `친구 ${k}명에게 ${b}개씩 줘요!` }; }
  const k = randInt(2, 3 + Math.floor(lv / 3)), b = randInt(2, 3 + Math.floor(lv / 2)); return { kind: 'div', k, b, n: k * b, ans: b, prompt: `${k * b} ÷ ${k} = ?`, hint: `친구 ${k}명에게 똑같이 나눠 줘요!` };
}

function choices(ans) {
  const s = new Set([ans]);
  while (s.size < 3) { const c = ans + randInt(-3, 3); if (c >= 0 && c !== ans) s.add(c); }
  return shuffle([...s]);
}

export function createMathScene(app) {
  const sc = { buttons: [], phase: 'select', stars: 0, round: 0, apples: [], zones: [], prob: null, wrong: 0, firstTry: true, shake: 0, timer: 0 };

  sc.enter = () => {
    sc.phase = 'select'; sc.buildSelect(); input.range = { lo: 0.2, hi: 0.8 };
    sc.restoreBody = input.bodyMode; sc.note = '';
    if (input.bodyMode) { setBodyMode(false); sc.note = '사과를 집으려면 손가락이 보여야 해서 손 인식 모드로 바꿨어요'; sc.bigNote = 4; } // 크게 안내 // 전신 모드는 손가락 모양(집기·주먹)을 못 읽음
  };
  sc.leave = () => { if (sc.restoreBody) { setBodyMode(true); sc.restoreBody = false; } };

  sc.backBtn = () => new Button({ x: 40, y: 30, w: 220, h: 90, label: '← 메뉴', color: '#555c70', fontSize: 40, dwellTime: 0.8, onClick: () => app.go('brainhub') });

  sc.buildSelect = () => {
    const items = [['add', '➕ 덧셈', '#ff6b6b'], ['sub', '➖ 뺄셈', '#4dabf7'], ['mul', '✖️ 곱셈', '#ffa94d'], ['div', '➗ 나눗셈', '#51cf66'], ['mix', '🎲 섞어서', '#b57bff']];
    sc.buttons = [sc.backBtn()];
    items.forEach(([k, label, col], i) => {
      const x = 150 + (i % 3) * 570, y = 330 + Math.floor(i / 3) * 280;
      sc.buttons.push(new Button({ x, y, w: 520, h: 230, label, color: col, fontSize: 70, onClick: () => sc.start(k) }));
    });
  };

  sc.start = (kind) => { sc.kind = kind; sc.round = 0; sc.stars = 0; sc.nextRound(); };

  sc.nextRound = () => {
    if (sc.round >= ROUNDS) { sc.phase = 'result'; sfx.win(); burst(W / 2, 400, '#ffd84a', 80, 900);
      sc.buttons = [new Button({ x: 560, y: 720, w: 380, h: 140, label: '다시 하기', color: '#51cf66', onClick: () => sc.buildSelect() || (sc.phase = 'select') }),
        new Button({ x: 980, y: 720, w: 380, h: 140, label: '모드 선택', color: '#555c70', onClick: () => app.go('brainhub') })]; return; }
    const p = sc.prob = makeProblem(sc.kind, sc.round);
    sc.fruit = FRUITS[sc.round % 3 === 0 ? 0 : Math.floor(Math.random() * 3)]; // 매 라운드 과일이 바뀜
    sc.apples = []; sc.zones = []; sc.phase = 'move'; sc.firstTry = true; sc.hintMsg = ''; sc.buttons = [sc.backBtn()];
    const zone = (o) => { const z = Object.assign({ count: 0 }, o); sc.zones.push(z); return z; };
    const fill = (z, n, kind = 'plate') => {
      const cols = Math.max(1, Math.floor((z.w - 40) / (R * 2.2)));
      for (let i = 0; i < n; i++) {
        const cx = z.x + 30 + R + (i % cols) * R * 2.2, cy = z.y + z.h - 40 - R - Math.floor(i / cols) * R * 2.0;
        sc.apples.push({ x: cx, y: cy, held: null, wob: Math.random() * 6 });
      }
    };
    if (p.kind === 'add') {
      const a = zone({ x: 90, y: 560, w: 560, h: 380, type: 'plate', label: '접시' }), b = zone({ x: 1270, y: 560, w: 560, h: 380, type: 'plate', label: '접시' });
      zone({ x: 680, y: 500, w: 560, h: 450, type: 'basket', label: '바구니', main: true });
      fill(a, p.a); fill(b, p.b);
    } else if (p.kind === 'sub') {
      const bk = zone({ x: 150, y: 480, w: 780, h: 470, type: 'basket', label: '바구니', main: true });
      zone({ x: 1090, y: 560, w: 680, h: 380, type: 'plate', label: '내보낼 접시', out: true });
      fill(bk, p.n);
    } else {
      const k = p.k, bw = Math.min(380, (W - 160) / k - 30), total = k * (bw + 30) - 30, x0 = (W - total) / 2;
      for (let i = 0; i < k; i++) zone({ x: x0 + i * (bw + 30), y: 395, w: bw, h: 245, type: 'basket', label: `친구 ${i + 1}`, bk: true, friend: FRIENDS[i % FRIENDS.length] });
      const pile = zone({ x: 330, y: 750, w: 1260, h: 290, type: 'plate', label: sc.fruit.name + ' 더미', pile: true });
      const n = p.kind === 'mul' ? p.k * p.b : p.n;
      // 더미: 넓게 흩뿌림
      for (let i = 0; i < n; i++) sc.apples.push({ x: pile.x + 90 + (i % 12) * 98 + rand(-8, 8), y: pile.y + 85 + Math.floor(i / 12) * 90 + rand(-8, 8), held: null, wob: Math.random() * 6 });
    }
  };

  const inZ = (z, x, y) => x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h;
  const countZ = (z) => sc.apples.filter(a => !a.held && inZ(z, a.x, a.y)).length;

  function checkDone() {
    const p = sc.prob, Z = sc.zones;
    sc.zones.forEach(z => z.count = countZ(z));
    const loose = sc.apples.filter(a => !a.held && !Z.some(z => inZ(z, a.x, a.y))).length;
    const held = sc.apples.some(a => a.held);
    if (held) return false;
    if (p.kind === 'add') return Z[2].count === p.a + p.b;
    if (p.kind === 'sub') return Z[1].count === p.m && Z[0].count === p.n - p.m && loose === 0;
    const bks = Z.filter(z => z.bk), pile = Z.find(z => z.pile);
    if (pile.count === 0 && loose === 0) {
      const per = p.kind === 'mul' ? p.b : p.b;
      if (bks.every(z => z.count === per)) return true;
      sc.hintMsg = '모든 바구니에 똑같이 담겼는지 세어 봐요!';
    } else sc.hintMsg = '';
    return false;
  }

  function showAnswer() {
    sc.phase = 'answer'; sfx.good();
    const cs = choices(sc.prob.ans);
    sc.buttons = [sc.backBtn()];
    cs.forEach((c, i) => sc.buttons.push(new Button({ x: 380 + i * 400, y: 110 + 0, w: 330, h: 120, label: String(c), color: ['#ff6b6b', '#4dabf7', '#ffa94d'][i], fontSize: 76, dwellTime: 0.8, camDwell: 2.5, // 정답 버튼은 두 손 모으기 2.5초
      onClick: function () { sc.pick(c, this); } })));
    sc.buttons.slice(1).forEach(b => { b.onClick = b.onClick.bind(b); });
  }

  sc.pick = (c, btn) => {
    if (c === sc.prob.ans) {
      if (sc.firstTry) { sc.stars++; floatText(W / 2, 330, '⭐ +1', '#ffd84a'); }
      burst(btn.x + btn.w / 2, btn.y + btn.h / 2, '#ffd84a', 60, 800); sfx.win();
      spriteBurst(sc.fruit.slices, W / 2, 760, 16, 900, 100); // 과일이 쪼개져 튀어 오름
      sc.phase = 'cheer'; sc.timer = 1.6; sc.buttons = [sc.backBtn()]; sc.round++;
    } else { sc.firstTry = false; sc.shake = 0.4; sfx.bad(); btn.enabled = false; btn.color = '#777'; }
  };

  sc.update = (dt) => {
    if (sc.bigNote > 0) { sc.bigNote -= dt; return; } // 안내를 읽는 동안은 버튼이 눌리지 않음
    sc.shake = Math.max(0, sc.shake - dt);
    updateButtons(sc.buttons, dt);
    if (sc.phase === 'cheer') { sc.timer -= dt; if (sc.timer <= 0) sc.nextRound(); }
    if (sc.phase !== 'move' && sc.phase !== 'answer') return;

    // 집기/놓기
    for (const h of input.hands) {
      if (h.grabDown && sc.phase === 'move') {
        // 잡기 직전 편 손 위치(손가락 끝) 기준으로 사과 선택, 손바닥 중심(주먹)이어도 같은 사과를 집음
        let best = null, bd = R * 2.6;
        for (const a of sc.apples) { if (a.held) continue; const d = Math.min(Math.hypot(a.x - h.openX, a.y - h.openY), Math.hypot(a.x - h.x, a.y - h.y)); if (d < bd) { bd = d; best = a; } }
        if (best) { best.held = h.id; best.offx = best.x - h.x; best.offy = best.y - h.y; best.lift = 0; best.pull = h.fist ? 1 : 0.3; sfx.grab(); }
      }
    }
    for (const a of sc.apples) {
      if (!a.held) continue;
      const h = input.hands.find(h => h.id === a.held);
      if (!h || !h.grab) { a.held = null; sfx.drop(); a.pop = 1; continue; }
      const pl = a.pull ?? 0.3; a.x += (h.x + a.offx * pl - a.x) * Math.min(1, dt * 22); a.y += (h.y + a.offy * pl - a.y) * Math.min(1, dt * 22);
      a.lift = Math.min(1, (a.lift || 0) + dt * 8);
    }
    // 놓인 사과: 컨테이너 안으로 정리 + 겹침 해소
    const free = sc.apples.filter(a => !a.held);
    for (const a of free) {
      const z = sc.zones.find(z => inZ(z, a.x, a.y));
      if (z) { a.x = clamp(a.x, z.x + R + 6, z.x + z.w - R - 6); a.y = clamp(a.y, z.y + R + 30, z.y + z.h - R - 10); }
      else { a.x = clamp(a.x, R, W - R); a.y = clamp(a.y, 280, H - R); }
      a.pop = Math.max(0, (a.pop || 0) - dt * 4); a.lift = 0;
    }
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
      const a = free[i], b = free[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = R * 1.9;
      if (d < min) { const push = (min - d) * 0.5 * Math.min(1, dt * 12), ux = dx / d, uy = dy / d; a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; }
    }
    if (sc.phase === 'move' && checkDone()) showAnswer();
    else if (sc.phase === 'move') sc.zones.forEach(z => z.count = countZ(z));
  };

  function drawApple(g, a, t) {
    const lift = a.lift || 0, pop = a.pop || 0, x = a.x, y = a.y - lift * 24 - Math.sin(pop * 3.14) * 14;
    g.save();
    if (lift) { g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(a.x + 8, a.y + R * 0.9, R * 0.9, R * 0.3, 0, 0, 7); g.fill(); }
    const s = 1 + lift * 0.15 + Math.sin(pop * 3.14) * 0.1;
    g.translate(x, y); g.scale(s, s);
    if (a.held) g.rotate(Math.sin(t * 8 + a.wob) * 0.08);
    const fi = img('obj_' + sc.fruit.key);
    if (fi) { const hh = sc.fruit.h, ww = fi.naturalWidth * hh / fi.naturalHeight; g.drawImage(fi, -ww / 2, -hh / 2 + 4, ww, hh); g.restore(); return; }
    const gr = g.createRadialGradient(-R * .3, -R * .35, R * .1, 0, 0, R * 1.1);
    gr.addColorStop(0, '#ff8f8f'); gr.addColorStop(.55, '#e5252a'); gr.addColorStop(1, '#8f0d14');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -R * .75);
    g.bezierCurveTo(R * .5, -R * 1.05, R * 1.15, -R * .4, R * .95, R * .25);
    g.bezierCurveTo(R * .8, R * .9, R * .3, R * 1.05, 0, R * .88);
    g.bezierCurveTo(-R * .3, R * 1.05, -R * .8, R * .9, -R * .95, R * .25);
    g.bezierCurveTo(-R * 1.15, -R * .4, -R * .5, -R * 1.05, 0, -R * .75); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-R * .42, -R * .3, R * .16, R * .3, .6, 0, 7); g.fill();
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -R * .7); g.quadraticCurveTo(R * .05, -R * 1.0, R * .2, -R * 1.2); g.stroke();
    g.fillStyle = '#4cc04a'; g.beginPath(); g.ellipse(R * .4, -R * .98, R * .3, R * .14, -.5, 0, 7); g.fill();
    g.restore();
  }

  function drawZone(g, z, front) {
    if (z.friend && !front) sprite(g, z.friend, z.x + z.w / 2, z.y - 60, 230); // 친구가 바구니 뒤에서 얼굴을 내밀고 기다림
    if (z.type === 'basket') {
      if (!front) {
        rr(g, z.x, z.y, z.w, z.h, 40); g.fillStyle = 'rgba(70,40,15,.85)'; g.fill();
      } else {
        // 앞쪽 테두리 (사과 아래쪽을 가려 바구니 깊이감)
        const fh = z.h * 0.28, fy = z.y + z.h - fh;
        const gr = g.createLinearGradient(0, fy, 0, z.y + z.h); gr.addColorStop(0, '#c98a4b'); gr.addColorStop(1, '#8a5524');
        g.save(); rr(g, z.x - 8, fy, z.w + 16, fh + 6, 28); g.fillStyle = gr; g.fill(); g.clip();
        g.strokeStyle = 'rgba(60,30,5,.35)'; g.lineWidth = 6;
        for (let x = z.x - 20; x < z.x + z.w + 40; x += 44) { g.beginPath(); g.moveTo(x, fy); g.lineTo(x - 24, z.y + z.h); g.stroke(); }
        g.restore();
        rr(g, z.x - 12, z.y - 6, z.w + 24, 34, 17); g.fillStyle = '#a8692f'; g.fill();
      }
    } else if (!front) {
      rr(g, z.x, z.y, z.w, z.h, 40); g.fillStyle = z.out ? 'rgba(80,160,255,.28)' : 'rgba(255,255,255,.16)'; g.fill();
      g.setLineDash([16, 14]); g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke(); g.setLineDash([]);
    }
    if (front) {
      const showCount = z.type === 'basket' || z.out || sc.prob.kind === 'add';
      if (!z.friend) text(g, z.label, z.x + z.w / 2, z.y - 26, 36, 'rgba(255,255,255,.85)', 'center', 800);
      if (showCount) {
        const cx = z.x + z.w / 2, cy = z.y + z.h + 40;
        g.beginPath(); g.arc(cx, cy, 36, 0, 7); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill();
        text(g, String(z.count), cx, cy + 2, 48, '#ffe066', 'center', 900);
      }
    }
  }

  sc.draw = (g, t) => {
    if (sc.phase === 'select') {
      shadowText(g, '수학놀이', W / 2 + 60, 190, 96, '#fff');
      sprite(g, 'obj_apple', W / 2 + 60 - textW(g, '수학놀이', 96) / 2 - 80, 185, 120);
      text(g, '어떤 계산을 해 볼까요?', W / 2, 270, 44, 'rgba(255,255,255,.85)', 'center');
      mascot(g, 'chr_math', 1550, 880, 300, t, 6);
      if (sc.note) text(g, sc.note, W / 2, 960, 36, '#ffe066', 'center');
      sc.buttons.forEach(b => drawButton(g, b));
      if (sc.bigNote > 0) { // 전신 모드로 들어왔을 때: 화면 가운데에 큰 안내판 (끝나기 전 0.6초 동안 사라짐)
        g.save(); g.globalAlpha = Math.min(1, sc.bigNote / 0.6);
        rr(g, W / 2 - 780, 290, 1560, 440, 50); g.fillStyle = 'rgba(8,12,40,.9)'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#ffd43b'; g.stroke();
        shadowText(g, '전신 모드는 쓸 수 없어요', W / 2, 420, 96, '#ffe066');
        shadowText(g, '손 인식 모드로 들어갑니다', W / 2, 545, 80, '#fff');
        text(g, '사과를 집으려면 손가락이 보여야 해요 · 카메라 가까이에서 해요', W / 2, 650, 40, '#cfe3ff', 'center');
        g.restore();
      }
      return;
    }
    if (sc.phase === 'result') {
      shadowText(g, '참 잘했어요!', W / 2, 220, 120, '#ffe066');
      for (let i = 0; i < ROUNDS; i++) star(g, W / 2 - (ROUNDS - 1) * 70 + i * 140, 420, 56, i < sc.stars ? '#ffd84a' : 'rgba(255,255,255,.25)');
      shadowText(g, `별 ${sc.stars} / ${ROUNDS}`, W / 2, 570, 80, '#fff');
      mascot(g, 'chr_win', 330, 1040, 440, t, 14); mascot(g, 'gm_trophy', 1590, 1040, 520, t + 1, 14);
      sc.buttons.forEach(b => drawButton(g, b)); return;
    }
    // 문제 배너
    g.save(); if (sc.shake > 0) g.translate(Math.sin(t * 60) * 10 * sc.shake, 0);
    shadowText(g, sc.prob.prompt, W / 2, sc.phase === 'answer' ? 330 : 120, sc.phase === 'answer' ? 120 : 100, '#fff');
    g.restore();
    text(g, sc.hintMsg || (sc.phase === 'move' ? sc.prob.hint : sc.phase === 'answer' ? '정답을 손가락으로 터치해요!' : '와, 정답이에요! 🎉'), W / 2, sc.phase === 'answer' ? 420 : 205, 42, '#cfe3ff', 'center', 800);
    text(g, `${Math.min(sc.round + 1, ROUNDS)} / ${ROUNDS}`, W - 60, 60, 44, '#fff', 'right'); text(g, `⭐ ${sc.stars}`, W - 60, 120, 44, '#ffd84a', 'right');
    sc.zones.forEach(z => drawZone(g, z, false));
    sc.apples.filter(a => !a.held).forEach(a => drawApple(g, a, t));
    sc.zones.forEach(z => drawZone(g, z, true));
    sc.apples.filter(a => a.held).forEach(a => drawApple(g, a, t));
    if (sc.phase === 'cheer') mascot(g, 'chr_win', W / 2, 1070, 440, t, 24);
    if (sc.shake > 0) mascot(g, 'chr_sad', 1740, 450, 220, t, 0);
    sc.buttons.forEach(b => drawButton(g, b));
  };
  return sc;
}
