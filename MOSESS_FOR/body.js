// 전신 모드: 멀리 서서 플레이할 때, 전신 인식의 양 손목을 '손'처럼 쓰고 몸 중심·방어 자세를 계산한다.
// 손가락 인식은 이 거리에서 불안정하므로 전신 모드에서는 손 인식을 끈다(노트북 부담도 줄어듦).
import { W, H, text, clamp } from './core.js';
import { input, OneEuro } from './hand.js';
import { pose, initPose } from './pose.js';

const GRACE = 0.3;
let prevHip = null;
const hands = new Map();
let lastT = 0;

function newHand(id, t) {
  return {
    id, x: 0, y: 0, tipX: 0, tipY: 0, pinchX: 0, pinchY: 0, palmX: 0, palmY: 0, openX: 0, openY: 0,
    gesture: 'open', pinching: false, fist: false, grab: false, grabDown: false, grabUp: false, pinchDown: false, pinchUp: false,
    curl: 2, pd: 1, label: '', seen: t, fresh: false, fx: [new OneEuro(0.8, 0.02), new OneEuro(0.8, 0.02)],
  };
}

export function setBodyMode(on) {
  if (on && input.mode !== 'camera') return;
  input.bodyMode = !!on;
  pose.active = !!on;
  if (on) initPose();
  else { hands.clear(); input.hands = []; input.body = null; }
}

// 전신 모드: 손목을 카메라 화면과 1:1로 맞춤(늘리지 않음). 그래서 화면의 손 그림이 실제 손·뼈대 위치에 정확히 겹침
const mapX = (nx) => (1 - clamp(nx, 0, 1)) * W; // 거울 모드
const mapY = (ny) => clamp(ny, 0, 1) * H;

export function updateBody(now) {
  if (!input.bodyMode || input.mode !== 'camera') return;
  const t = now / 1000, dt = lastT ? Math.min(0.1, t - lastT) : 1 / 30; lastT = t;
  const lm = pose.lm;
  if (lm) {
    // 손목 원본 위치 (거울 좌표). 믿음(visibility)이 낮으면 아예 쓰지 않음
    const raw = {};
    for (const [key, idx] of [['L', 15], ['R', 16]]) { const p = lm[idx]; if (p && (p.visibility ?? 1) >= 0.5) raw[key] = { x: mapX(p.x), y: mapY(p.y), v: p.visibility ?? 1 }; }
    // ① 한 손을 휘둘러 반대 팔과 겹칠 때, 모델이 왼손·오른손 이름을 서로 바꿔 읽는 것을 바로잡음 (이전 위치와의 거리가 훨씬 가까운 쪽으로 다시 배정)
    const pl = hands.get('L'), pr = hands.get('R');
    if (raw.L && raw.R && pl && pr && t - pl.seen < 0.4 && t - pr.seen < 0.4) {
      // 이전 위치뿐 아니라 가던 방향(속도)까지 감안한 예상 위치와 비교: 교차한 뒤에도 계속 같은 방향으로 가는 쪽을 같은 손으로 이음
      const dd = (r, h) => Math.hypot(r.x - (h.x + (h.vx || 0) * dt * 3), r.y - (h.y + (h.vy || 0) * dt * 3));
      if (dd(raw.R, pl) + dd(raw.L, pr) < (dd(raw.R, pr) + dd(raw.L, pl)) * 0.8) { const tmp = raw.L; raw.L = raw.R; raw.R = tmp; }
    }
    for (const key of ['L', 'R']) {
      const r = raw[key]; if (!r) continue;
      let h = hands.get(key); if (!h) { h = newHand('b' + key, t); hands.set(key, h); }
      // ② 팔에 가려져 갑자기 멀리 튀는 값은 몇 프레임 무시하고 이전 위치를 유지 (진짜 이동이면 곧 따라감)
      const had = h.fx[0].x !== null, jump = had ? Math.hypot(r.x - h.x, r.y - h.y) : 0;
      if (had && jump > 260 && r.v < 0.9 && (h.rej = (h.rej || 0) + 1) <= 4) { h.seen = t; continue; }
      h.rej = 0;
      let x = h.fx[0].filter(r.x, dt), y = h.fx[1].filter(r.y, dt);
      // ③ 믿음이 낮을수록 천천히 따라가서 떨림을 줄임
      if (had && r.v < 0.75) { const k = 0.35 + 0.65 * (r.v - 0.5) / 0.25; x = h.x + (x - h.x) * k; y = h.y + (y - h.y) * k; }
      { // 팔이 향한 방향: 가장 가까운 팔꿈치 → 손목. 칼이 내 팔의 연장선처럼 놓이게 함
        let best = null, bd = 1e9;
        for (const ei of [13, 14]) { const e = lm[ei]; if (!e || (e.visibility ?? 1) < 0.4) continue; const ex = mapX(e.x), ey = mapY(e.y), dd = Math.hypot(ex - x, ey - y); if (dd < bd) { bd = dd; best = { ex, ey, ei }; } }
        if (best && bd > 40) { const raw = Math.atan2(y - best.ey, x - best.ex); if (h.armAng === undefined) h.armAng = raw; else { let d = (raw - h.armAng) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) > 0.035) h.armAng += d * 0.18; } } // 작은 떨림(2도 이내)은 무시하고, 방향은 천천히 따라감
        // 주먹 위치: 검지·새끼 뿌리 점(17~20번)의 가운데. 안 보이면 손목에서 팔뚝 방향으로 팔뚝 길이의 40% 앞. (칼 손잡이를 손목이 아니라 주먹에 두려고)
        let fist = null, fd = 1e9;
        for (const [a, b] of [[17, 19], [18, 20]]) { const pa = lm[a], pb = lm[b]; if (!pa || !pb || (pa.visibility ?? 1) < 0.5 || (pb.visibility ?? 1) < 0.5) continue; const cx = mapX((pa.x + pb.x) / 2), cy = mapY((pa.y + pb.y) / 2), dd = Math.hypot(cx - x, cy - y); if (dd < fd) { fd = dd; fist = { cx, cy }; } }
        let ox = 0, oy = 0;
        if (fist && fd < 160) { ox = fist.cx - x; oy = fist.cy - y; } else if (best && bd > 40) { ox = (x - best.ex) * 0.4; oy = (y - best.ey) * 0.4; }
        h.fox = h.fox === undefined ? ox : h.fox + (ox - h.fox) * 0.3; h.foy = h.foy === undefined ? oy : h.foy + (oy - h.foy) * 0.3;
        h.fistX = x + h.fox; h.fistY = y + h.foy;
        // 어깨 → 주먹 방향: 칼이 팔 전체의 연장선처럼 몸 바깥을 향하게 할 때 씀 (팔꿈치와 같은 쪽 어깨)
        const sh = best && lm[best.ei - 2];
        if (sh && (sh.visibility ?? 1) >= 0.4) { const sx = mapX(sh.x), sy = mapY(sh.y);
          if (Math.hypot(h.fistX - sx, h.fistY - sy) > 60) { const raw = Math.atan2(h.fistY - sy, h.fistX - sx); if (h.reachAng === undefined) h.reachAng = raw; else { let d = (raw - h.reachAng) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) > 0.03) h.reachAng += d * 0.25; } } }
      }
      if (had) { h.vx = (h.vx || 0) + ((x - h.x) / dt - (h.vx || 0)) * 0.4; h.vy = (h.vy || 0) + ((y - h.y) / dt - (h.vy || 0)) * 0.4; } // 이동 속도(px/초) 기록
      h.x = h.tipX = h.pinchX = h.palmX = h.openX = x; h.y = h.tipY = h.pinchY = h.palmY = h.openY = y; h.seen = t;
    }
  }
  input.hands = [...hands.values()].filter(h => t - h.seen < GRACE);
  // 몸 중심(어깨 중앙)과 방어 자세(양팔 X자)
  let body = { ok: false, x: W / 2, y: H / 2, guard: false };
  if (lm && lm[11] && lm[12] && (lm[11].visibility ?? 1) > 0.5 && (lm[12].visibility ?? 1) > 0.5) {
    const sx = (lm[11].x + lm[12].x) / 2, sy = (lm[11].y + lm[12].y) / 2, sw = Math.abs(lm[11].x - lm[12].x) || 0.1;
    body = { ok: true, x: mapX(sx), y: mapY(sy), guard: false };
    if (lm[23] && lm[24] && (lm[23].visibility ?? 1) > 0.4 && (lm[24].visibility ?? 1) > 0.4) { // 허리 = 양쪽 엉덩이의 가운데
      const wx = mapX((lm[23].x + lm[24].x) / 2), wy = mapY((lm[23].y + lm[24].y) / 2);
      body.hx = prevHip ? prevHip.x + (wx - prevHip.x) * 0.5 : wx; body.hy = prevHip ? prevHip.y + (wy - prevHip.y) * 0.5 : wy; prevHip = { x: body.hx, y: body.hy }; // 떨림 줄이기
    } else prevHip = null;
    const a = lm[15], b = lm[16];
    if (a && b && (a.visibility ?? 1) > 0.4 && (b.visibility ?? 1) > 0.4) {
      const crossed = (a.x - b.x) * (lm[11].x - lm[12].x) < 0; // 손목이 서로 엇갈림
      const inChest = [a, b].every(w => w.y > sy - 0.6 * sw && w.y < sy + 1.9 * sw);
      body.guard = crossed && inChest;
    }
  }
  input.body = body;
}

// 화면 아래 안내: 전신 인식 상태
export function drawBodyStatus(g) {
  if (!input.bodyMode) return;
  const msg = !pose.ready ? '전신 인식 준비 중...' : input.body && input.body.ok ? '전신이 보여요!' : '뒤로 물러나 머리부터 발끝까지 보이게 서 주세요';
  text(g, '전신 모드 · ' + msg, W / 2, 1030, 36, input.body && input.body.ok ? '#8ce99a' : '#ffe066', 'center');
}
