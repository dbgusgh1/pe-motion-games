// 손으로 누르는 버튼: 손가락을 올려 1초 머무르거나, 올린 채 '집기' 하면 선택
import { input } from './hand.js';
import { rr, text, sfx } from './core.js';

export class Button {
  constructor(o) { Object.assign(this, { dwellTime: 1.0, color: '#3a7bff', fontSize: 52, dwell: 0, hover: 0, cool: 0, enabled: true }, o); }
  contains(x, y) { return x >= this.x && x <= this.x + this.w && y >= this.y && y <= this.y + this.h; }
}

// 카메라 모드에서는 '두 손을 모았을 때'만 버튼을 누를 수 있음 (지나가는 손에 잘못 반응하는 것을 막음)
let joined = false;
// 카메라 모드에서 버튼을 누르려면 두 손을 모은 채 이 시간(초) 동안 버튼 위에 있어야 함
export const CAMERA_DWELL = 1.5;
export function updatePair() {
  const hs = input.hands;
  if (input.mode !== 'camera' || hs.length < 2) { joined = false; input.pair = null; return; }
  const d = Math.hypot(hs[0].x - hs[1].x, hs[0].y - hs[1].y);
  joined = joined ? d < 380 : d < 240; // 한 번 모이면 조금 벌어져도 유지(깜빡임 방지)
  input.pair = joined ? { x: (hs[0].x + hs[1].x) / 2, y: (hs[0].y + hs[1].y) / 2 } : null;
}
export const pickHint = () => input.mode === 'camera' ? '두 손을 모아 버튼 위에 ' + CAMERA_DWELL + '초!' : '버튼을 클릭해요';

export function updateButtons(btns, dt) {
  const camera = input.mode === 'camera';
  const pairPtrs = camera ? (input.pair ? [input.pair] : []) : input.hands;
  for (const b of btns) {
    b.cool = Math.max(0, b.cool - dt);
    let over = false, fire = false;
    const ptrs = camera && b.single ? input.hands : pairPtrs; // single: 한 손으로 가리켜도 선택됨 (캐릭터 고르기처럼 실수해도 괜찮은 곳)
    if (b.enabled) for (const h of ptrs) {
      if (b.contains(h.x, h.y) || (h.openX !== undefined && b.contains(h.openX, h.openY))) { over = true; if (!camera && h.grabDown) fire = true; }
    }
    if (over) b.dwell += dt; else b.dwell = Math.max(0, b.dwell - dt * 2);
    b.hover += ((over ? 1 : 0) - b.hover) * Math.min(1, dt * 14);
    b.need = camera ? (b.camDwell ?? (b.single ? 1.5 : Math.max(b.dwellTime, CAMERA_DWELL))) : b.dwellTime; // 손 인식은 5초, 마우스는 원래 시간
    if (b.dwell >= b.need) fire = true;
    if (fire && b.cool <= 0 && b.enabled) { b.dwell = 0; b.cool = 0.6; sfx.click(); b.onClick && b.onClick(); return; }
  }
}

export function drawButton(g, b) {
  g.save();
  const s = 1 + b.hover * 0.06, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  g.translate(cx, cy); g.scale(s, s); g.translate(-cx, -cy);
  if (b.draw) { b.draw(g, b); }
  else {
    g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 20; g.shadowOffsetY = 8;
    const grad = g.createLinearGradient(0, b.y, 0, b.y + b.h);
    grad.addColorStop(0, lighten(b.color, 40)); grad.addColorStop(1, b.color);
    rr(g, b.x, b.y, b.w, b.h, Math.min(36, b.h / 3)); g.fillStyle = b.enabled ? grad : '#666'; g.fill();
    g.shadowColor = 'transparent';
    text(g, b.label, cx, cy - 2, b.fontSize, '#fff', 'center', 900);
  }
  // 머무름 진행: 아래 막대 + 버튼 가운데의 둥근 게이지 (누르고 있다는 걸 잘 보이게)
  if (b.dwell > 0.05) {
    const p = Math.min(1, b.dwell / (b.need || b.dwellTime));
    rr(g, b.x + 14, b.y + b.h - 20, (b.w - 28) * p, 10, 5); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
    const rad = Math.min(60, Math.min(b.w, b.h) * 0.28);
    g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fillStyle = 'rgba(8,12,40,.45)'; g.fill();
    g.beginPath(); g.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.lineWidth = 12; g.strokeStyle = '#ffd43b'; g.stroke();
  }
  g.restore();
}

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt), gg = Math.min(255, ((n >> 8) & 255) + amt), bb = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${gg},${bb})`;
}
