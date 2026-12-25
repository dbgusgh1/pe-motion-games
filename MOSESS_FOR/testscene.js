// 몸·손 인식 테스트 화면: 카메라가 내 몸과 손을 어떻게 읽는지 눈으로 확인 (전신 모드 / 손 모드)
import { W, H, sprite, rr, text, shadowText } from './core.js';
import { input, stats, cam as camInfo, nextCamera, setDelegate } from './hand.js'; // camInfo: 카메라·인식 엔진 정보 (draw 안의 cam 변수와 이름이 겹치지 않게)
import { pose } from './pose.js';
import { setBodyMode } from './body.js';
import { armsOutNow } from './body2.js';
import { Button, updateButtons, drawButton } from './ui.js';

const SHAPE_NAME = { open: '편 손', fist: '주먹', pinch: '집기', peace: '가위(브이)' };
const rms = (q) => { // 최근 위치들이 평균에서 평균 몇 px 흔들리는지 (손 떨림 지표)
  if (q.length < 6) return 0; let mx = 0, my = 0; for (const p of q) { mx += p.x; my += p.y; } mx /= q.length; my /= q.length;
  let s = 0; for (const p of q) s += (p.x - mx) ** 2 + (p.y - my) ** 2; return Math.sqrt(s / q.length);
};

export function createTestScene(app) {
  const sc = { buttons: [], hist: {}, fps: 60, base: null, baseN: 0, baseT: 0, chips: [], bright: -1, brightT: 0, noFindT: 0, autoTried: false };
  const probe = document.createElement('canvas'); probe.width = 32; probe.height = 18; const pg = probe.getContext('2d', { willReadFrequently: true });
  const measureBright = () => { const v = input.video; if (!v || v.readyState < 2) return -1; try { pg.drawImage(v, 0, 0, 32, 18); const d = pg.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; return Math.round(s / (d.length / 4)); } catch (e) { return -1; } };
  sc.videoAlpha = 0.95; // 카메라 화면을 또렷하게
  sc.enter = () => {
    input.range = { lo: 0.16, hi: 0.84 }; sc.hist = {}; sc.base = null; sc.baseN = 0; sc.baseT = 0;
    const mk = (x, w, label, color, fn) => new Button({ x, y: 30, w, h: 90, label, color, fontSize: 34, dwellTime: 0.8, onClick: fn });
    sc.buttons = [
      mk(40, 220, '← 메뉴', '#555c70', () => app.go('menu')),
      mk(290, 250, '전신 모드', '#2f9e44', () => { if (input.mode === 'camera') setBodyMode(true); }),
      mk(570, 250, '손 모드', '#3a7bff', () => { if (input.mode === 'camera') setBodyMode(false); }),
      mk(850, 330, '기준 다시 맞추기', '#e8590c', () => { sc.base = null; sc.baseN = 0; sc.baseT = 0; }),
      new Button({ x: 60, y: 925, w: 330, h: 70, label: '카메라 바꾸기', color: '#495057', fontSize: 30, dwellTime: 0.8, onClick: () => nextCamera() }),
      new Button({ x: 410, y: 925, w: 520, h: 70, label: '인식 방식 바꾸기 (GPU↔CPU)', color: '#495057', fontSize: 30, dwellTime: 0.8, onClick: () => setDelegate(camInfo.delegate === 'GPU' ? 'CPU' : 'GPU') }),
    ]; sc.noFindT = 0; sc.autoTried = false;
  };
  sc.update = (dt) => {
    updateButtons(sc.buttons, dt);
    sc.brightT -= dt; if (sc.brightT <= 0) { sc.brightT = 0.5; sc.bright = measureBright(); }
    // 인식은 도는데 한 번도 못 찾으면 → GPU 인식이 조용히 실패하는 PC일 수 있어 CPU 인식으로 자동 전환 (한 번만)
    const ready = input.bodyMode ? pose.ready : camInfo.handReady;
    if (input.mode === 'camera' && ready && stats.runs > 60 && stats.found === 0 && sc.bright > 25) sc.noFindT += dt; else sc.noFindT = 0;
    if (sc.noFindT > 10 && !sc.autoTried && camInfo.delegate === 'GPU') { sc.autoTried = true; setDelegate('CPU').then(() => { camInfo.note = '아무것도 찾지 못해서 CPU 인식으로 바꿨어요 (G 키로 되돌릴 수 있어요)'; }); }
    sc.fps += (Math.min(120, 1 / Math.max(dt, 1e-3)) - sc.fps) * 0.05;
    const now = performance.now() / 1000;
    for (const h of input.hands) { const q = (sc.hist[h.id] ??= []); q.push({ x: h.x, y: h.y, t: now }); while (q.length && now - q[0].t > 0.6) q.shift(); }
    for (const id of Object.keys(sc.hist)) if (!input.hands.some(h => String(h.id) === id)) delete sc.hist[id];
    // 기준 자세(처음 1.5초 동안 평균)
    const b = input.bodyMode && input.body && input.body.ok ? input.body : null;
    if (b && !sc.base) { sc.baseT += dt; sc.bx = (sc.bx || 0) + b.x; sc.by = (sc.by || 0) + b.y; sc.baseN++; if (sc.baseT > 1.5) { sc.base = { x: sc.bx / sc.baseN, y: sc.by / sc.baseN }; sc.bx = sc.by = 0; } }
    else if (!b) { sc.baseT = 0; sc.baseN = 0; sc.bx = sc.by = 0; }
    // 동작 체크
    const lm = pose.lm, on = (v) => !!v, chips = [];
    if (input.bodyMode) {
      const dx = b && sc.base ? b.x - sc.base.x : 0, dy = b && sc.base ? b.y - sc.base.y : 0;
      chips.push(['점프', on(sc.base && dy < -48)], ['숙이기', on(sc.base && dy > 68)], ['◀ 왼쪽 기울이기', on(sc.base && dx < -105)], ['오른쪽 기울이기 ▶', on(sc.base && dx > 105)]);
      const rUp = lm && lm[16] && lm[12] && lm[16].y < lm[12].y - 0.05, lUp = lm && lm[15] && lm[11] && lm[15].y < lm[11].y - 0.05;
      chips.push(['오른손 들기', on(rUp)], ['왼손 들기', on(lUp)], ['양팔 벌리기 (구멍 벽)', armsOutNow()]);
    } else {
      const shapes = input.hands.map(h => h.shape || 'open');
      for (const sh of ['open', 'fist', 'pinch', 'peace']) chips.push([SHAPE_NAME[sh], shapes.includes(sh)]);
    }
    chips.push(['두 손 모음', on(input.pair)], ['머리 위 두 손 (뒤로)', on(input.pair && input.pair.y < H * 0.22)]);
    sc.chips = chips;
  };
  sc.draw = (g, t) => {
    const cam = input.mode === 'camera', body = input.bodyMode;
    // 오른쪽 안내판
    rr(g, 1230, 140, 650, 900, 36); g.fillStyle = 'rgba(8,12,40,.82)'; g.fill();
    shadowText(g, '인식 테스트', 1555, 205, 56, '#ffe066');
    if (!cam) { text(g, '카메라로 시작해야 해요 (시작 화면에서 시작하기)', 1555, 300, 34, '#ff8a8a', 'center'); sc.buttons.forEach(b => drawButton(g, b)); return; }
    text(g, (body ? '전신 모드' : '손 모드') + '  ·  화면 ' + Math.round(sc.fps) + ' fps', 1555, 255, 34, body ? '#8ce99a' : '#74c0fc', 'center', 800);
    const slow = stats.detFps < 20 || stats.ms > 40; // 손 위치를 읽는 속도: 카메라 프레임 수 / 인식 횟수 / 한 번에 걸리는 시간
    text(g, '카메라 ' + stats.camFps.toFixed(0) + ' fps · 인식 ' + stats.detFps.toFixed(0) + '회/초 · ' + stats.ms.toFixed(0) + 'ms', 1555, 288, 24, slow ? '#ffa94d' : '#8ce99a', 'center', 800);
    // 몸 인식
    const bOK = body ? !!(input.body && input.body.ok) : input.hands.length > 0;
    rr(g, 1260, 300, 590, 62, 20); g.fillStyle = bOK ? 'rgba(81,207,102,.35)' : 'rgba(255,107,107,.35)'; g.fill();
    text(g, body ? (bOK ? '몸이 보여요 ✔' : '몸이 안 보여요 — 뒤로 물러서 머리부터 발끝까지!') : (bOK ? '손 ' + input.hands.length + '개 인식 ✔' : '손이 안 보여요 — 카메라에 손을 보여 주세요'), 1555, 342, 29, '#fff', 'center', 800);
    // 손마다: 이름 · 모양 · 위치 · 떨림
    let y = 385;
    const hands = [...input.hands].sort((a, b2) => a.x - b2.x);
    if (!hands.length) text(g, '손이 인식되지 않았어요', 1555, y + 40, 30, 'rgba(255,255,255,.6)', 'center');
    for (const h of hands.slice(0, 2)) {
      const side = (h.id === 'bL' || h.label === 'Left') ? '왼손' : '오른손', shape = h.shape || (h.fist ? 'fist' : h.pinching ? 'pinch' : 'open'), jit = rms(sc.hist[h.id] || []);
      const col = jit < 4 ? '#8ce99a' : jit < 10 ? '#ffd43b' : '#ff6b6b';
      rr(g, 1260, y, 590, 170, 24); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill();
      sprite(g, 'hand_' + shape + '_' + ((h.id === 'bL' || h.label === 'Left') ? 'L' : 'R'), 1345, y + 85, 130);
      text(g, side, 1440, y + 45, 36, '#fff', 'left', 900);
      text(g, body ? '(손가락 모양은 손 모드에서)' : SHAPE_NAME[shape], 1440, y + 92, body ? 24 : 40, body ? 'rgba(255,255,255,.6)' : '#ffe066', 'left', 800);
      text(g, '떨림 ' + jit.toFixed(1) + 'px', 1440, y + 138, 28, col, 'left', 800);
      rr(g, 1620, y + 120, 200, 16, 8); g.fillStyle = 'rgba(255,255,255,.18)'; g.fill(); rr(g, 1620, y + 120, Math.min(200, jit / 15 * 200), 16, 8); g.fillStyle = col; g.fill();
      y += 185;
    }
    y = Math.max(y, 385 + 2 * 185) + 10;
    // 동작 인식 칩
    text(g, '인식된 동작 (해 보세요!)', 1555, y + 8, 30, 'rgba(255,255,255,.75)', 'center', 700); y += 35;
    sc.chips.forEach(([name, lit], i) => {
      const cx = 1260 + (i % 2) * 300, cy = y + Math.floor(i / 2) * 62;
      rr(g, cx, cy, 290, 52, 26); g.fillStyle = lit ? 'rgba(81,207,102,.9)' : 'rgba(255,255,255,.1)'; g.fill(); if (lit) { g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); }
      text(g, name, cx + 145, cy + 36, 25, lit ? '#06310f' : 'rgba(255,255,255,.7)', 'center', 800);
    });
    if (body && !sc.base) text(g, '기준 자세를 재는 중… 가만히 서 주세요', 640, 1010, 36, '#ffe066', 'center');
    else text(g, body ? 'B 전신 · C 손 · 점프/숙이기/기울이기는 기준 자세 기준' : '손 모드: 주먹·편 손·집기·가위를 해 보세요 · B 전신', 640, 1010, 28, 'rgba(255,255,255,.85)', 'center', 700);
    // 왼쪽 아래: 진단 (카메라·밝기·인식 엔진 상태)
    rr(g, 40, 730, 1170, 185, 24); g.fillStyle = 'rgba(8,12,40,.78)'; g.fill();
    const IR = /\b(ir|infrared|depth)\b|적외선/i.test(camInfo.label), dark = sc.bright >= 0 && sc.bright < 25;
    const L = [
      ['카메라: ' + (camInfo.label || '(이름 모름)') + (camInfo.w ? ' · ' + camInfo.w + '×' + camInfo.h : '') + (IR ? '  ⚠ 적외선 카메라일 수 있어요 → [카메라 바꾸기]' : ''), IR ? '#ffa94d' : '#cfe3ff'],
      ['영상 밝기 ' + (sc.bright < 0 ? '?' : sc.bright + ' / 255') + (dark ? '  ⚠ 영상이 거의 까매요 (다른 프로그램이 카메라를 쓰거나 가려졌는지 확인)' : '  ✔'), dark ? '#ff8a8a' : '#8ce99a'],
      ['인식 방식 ' + camInfo.delegate + ' · 손 모델 ' + (camInfo.handReady ? '✔' : '…') + ' · 몸 모델 ' + (pose.ready ? '✔' : '…') + ' · 인식 ' + stats.runs + '번 중 ' + stats.found + '번 찾음', stats.runs > 60 && stats.found === 0 ? '#ffa94d' : '#cfe3ff'],
      [camInfo.note || (stats.runs > 60 && stats.found === 0 ? '카메라가 켜져 있는데 몸·손을 못 찾고 있어요 → 몸 전체가 보이게 서 보고, 계속 안 되면 [인식 방식 바꾸기]' : ''), '#ffe066'],
    ];
    L.forEach(([s, c], i) => { if (s) text(g, s, 62, 770 + i * 40, 26, c, 'left', 700); });
    sc.buttons.forEach(b => drawButton(g, b));
  };
  return sc;
}
