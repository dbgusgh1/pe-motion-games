// 손 추적 엔진: MediaPipe HandLandmarker → 화면 좌표 / 제스처(편 손·주먹·집기) / 잡기 이벤트
import { HandLandmarker, FilesetResolver } from './lib/vision_bundle.mjs';
import { W, H, canvas } from './core.js';

export const stats = { camFps: 0, detFps: 0, ms: 0, runs: 0, found: 0, lastFoundAt: 0, _cam: 0, _det: 0, _t: 0, _lastCT: -1 }; // 인식 속도 측정값 (인식 테스트 화면에 표시)
export function statFrame(v, now) { // 카메라에 새 프레임이 왔는지 세고, 1초마다 정리
  if (v.currentTime !== stats._lastCT) { stats._lastCT = v.currentTime; stats._cam++; }
  if (now - stats._t >= 1000) { stats.camFps = stats._cam * 1000 / (now - stats._t); stats.detFps = stats._det * 1000 / (now - stats._t); stats._cam = stats._det = 0; stats._t = now; }
}
export function statDetect(ms, found) { stats._det++; stats.runs++; if (found) { stats.found++; stats.lastFoundAt = performance.now(); } stats.ms += (ms - stats.ms) * 0.2; }
// 카메라와 인식 엔진 상태 (인식 테스트 화면에서 보여 주고, 문제를 찾는 데 씀)
let savedDelegate = 'GPU'; try { savedDelegate = localStorage.getItem('playfun-delegate') === 'CPU' ? 'CPU' : 'GPU'; } catch (e) { /* 저장소를 못 쓰면 기본값 */ }
export const cam = { label: '', w: 0, h: 0, devices: [], idx: -1, delegate: savedDelegate, note: '', handReady: false };
const IR_RE = /\b(ir|infrared|depth)\b|적외선|virtual|obs|snap camera/i; // 적외선·가상 카메라는 사람을 못 읽으니 피함
export function camErrorMessage(e) { // 카메라 오류를 쉬운 말로
  const n = (e && e.name) || '';
  if (n === 'NotAllowedError' || n === 'SecurityError') { if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return '카메라 사용이 막혀 있어요. 크롬이나 사파리로 열고, 주소창 옆 설정에서 카메라를 허용한 뒤 새로고침해 주세요.';
    return '카메라 사용이 막혀 있어요. Windows 설정 → 개인 정보 및 보안 → 카메라에서 "카메라 액세스"와 "데스크톱 앱이 카메라에 액세스하도록 허용"을 켜 주세요.'; }
  if (n === 'NotReadableError' || n === 'AbortError' || n === 'TrackStartError') return '카메라를 다른 프로그램(줌·카톡·브라우저 탭 등)이 쓰고 있거나 켤 수 없어요. 그 프로그램을 끄고 다시 시작해 주세요.';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError') return '카메라를 찾지 못했어요. 웹캠 연결을 확인해 주세요.';
  return '카메라를 열 수 없어요: ' + ((e && e.message) || e);
}
export const input = {
  hands: [],          // 손 객체 목록 (아래 newHand 참고)
  mode: 'none',       // 'camera' | 'mouse' | 'none'
  video: null,
  status: '대기 중',
  bodyMode: false,    // 전신 모드: 손 대신 전신 인식의 양 손목을 손으로 사용
  pair: null,         // 두 손을 모았을 때 두 손의 가운데 점 {x,y} (메뉴 선택용)
  body: null,         // {ok,x,y,guard}: 몸 중심과 방어 자세 (전신 모드에서 body.js가 채움)
  range: { lo: 0.2, hi: 0.8 }, // 카메라 영역 중 화면 전체에 대응시킬 구간
};

let landmarker = null, lastVideoTime = -1, nextId = 1, lastDetAt = -1e9, fileset = null;
const GRACE = 0.3; // 손이 잠깐 안 보여도 유지하는 시간(초)

// 카메라 열기: 제약을 단계적으로 낮춰 시도(어떤 웹캠은 해상도·프레임 조건에 실패함). 적외선 카메라를 고르면 일반 카메라로 바꿈
async function openStream(deviceId) {
  const tries = deviceId
    ? [{ video: { deviceId: { exact: deviceId }, width: { ideal: 960 }, height: { ideal: 540 } }, audio: false }, { video: { deviceId: { exact: deviceId } }, audio: false }]
    : [{ video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 60 }, facingMode: 'user' }, audio: false }, { video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }, { video: true, audio: false }];
  let last; for (const c of tries) { try { return await navigator.mediaDevices.getUserMedia(c); } catch (e) { last = e; if (e.name === 'NotAllowedError' || e.name === 'SecurityError') break; } }
  throw last;
}
async function attachStream(video, stream) {
  if (video.srcObject) video.srcObject.getTracks().forEach(t => t.stop());
  video.srcObject = stream; await video.play();
  const tr = stream.getVideoTracks()[0], st = tr.getSettings ? tr.getSettings() : {};
  cam.label = tr.label || ''; cam.w = st.width || video.videoWidth; cam.h = st.height || video.videoHeight;
  try { cam.devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); cam.idx = cam.devices.findIndex(d => d.label === cam.label || d.deviceId === st.deviceId); } catch (e) { /* 목록을 못 얻어도 진행 */ }
}
export async function initCamera(video) {
  input.video = video;
  input.status = '카메라 연결 중...';
  let stream = await openStream();
  await attachStream(video, stream);
  if (IR_RE.test(cam.label)) { // 적외선·가상 카메라가 잡혔으면 다른 카메라로
    const other = cam.devices.find(d => d.label && !IR_RE.test(d.label));
    if (other) { try { stream = await openStream(other.deviceId); await attachStream(video, stream); cam.note = '적외선 카메라 대신 일반 카메라로 바꿨어요'; } catch (e) { /* 그대로 사용 */ } }
  }
  input.status = '손 인식 모델 불러오는 중...';
  fileset = await FilesetResolver.forVisionTasks('./lib/wasm');
  await buildHand(cam.delegate);
  input.mode = 'camera'; input.status = '손을 카메라에 보여주세요';
}
const handOpts = (delegate) => ({
  baseOptions: { modelAssetPath: './models/hand_landmarker.task', delegate },
  runningMode: 'VIDEO', numHands: 2,
  minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6,
});
async function buildHand(delegate) {
  try { landmarker = await HandLandmarker.createFromOptions(fileset, handOpts(delegate)); cam.delegate = delegate; }
  catch (e) { console.warn(delegate + ' 실패, CPU로 전환', e); landmarker = await HandLandmarker.createFromOptions(fileset, handOpts('CPU')); cam.delegate = 'CPU'; }
  cam.handReady = true;
}
// 다음 카메라로 바꾸기 (여러 대일 때)
export async function nextCamera() {
  if (!input.video || cam.devices.length < 2) return false;
  const d = cam.devices[(cam.idx + 1) % cam.devices.length]; try { await attachStream(input.video, await openStream(d.deviceId)); cam.note = '카메라를 바꿨어요'; lastVideoTime = -1; return true; } catch (e) { cam.note = camErrorMessage(e); return false; }
}
// 인식 방식 바꾸기: GPU ↔ CPU. 어떤 PC는 GPU 인식이 조용히 아무것도 못 찾음 → CPU로 바꾸면 해결됨. 고른 방식은 기억함
export async function setDelegate(delegate) {
  cam.note = '인식 방식을 ' + delegate + '로 바꾸는 중...'; stats.found = 0; stats.runs = 0;
  try { if (landmarker) await buildHand(delegate); cam.delegate = delegate; const p = await import('./pose.js'); await p.rebuildPose(delegate); localStorage.setItem('playfun-delegate', delegate); cam.note = '인식 방식: ' + delegate; }
  catch (e) { console.warn(e); cam.note = '인식 방식을 바꾸지 못했어요'; }
}

// ---------- 마우스 대체 입력 (카메라 없이 테스트/시연용) ----------
const mouse = { x: W / 2, y: H / 2, down: false, tap: false }; // tap: 아주 짧은 클릭도 한 프레임은 '누름'으로 보이게 남겨 둠
// 화면 비율이 16:9가 아니면(휴대폰·태블릿) 그림 둘레에 여백이 생기므로, 여백을 빼고 게임 좌표로 바꿈
export function toStage(e) { const r = canvas.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H); return { x: (e.clientX - r.left - (r.width - W * k) / 2) / k, y: (e.clientY - r.top - (r.height - H * k) / 2) / k }; }
canvas.addEventListener('pointermove', e => { const q = toStage(e); mouse.x = q.x; mouse.y = q.y; });
canvas.addEventListener('pointerdown', e => { const q = toStage(e); mouse.x = q.x; mouse.y = q.y; mouse.down = true; mouse.tap = true; });
window.addEventListener('pointerup', () => { mouse.down = false; });
export function enableMouseMode() { input.mode = 'mouse'; input.hands = []; input.status = '마우스 모드 (클릭 = 잡기)'; }
// 카메라 모드로 (처음이면 카메라와 모델을 켜고, 이미 켜져 있으면 바로 전환)
export async function useCamera(video) {
  if (!landmarker) { await initCamera(video); return; }
  input.mode = 'camera'; input.hands = []; lastVideoTime = -1; input.status = '손을 카메라에 보여주세요';
}

// ---------- One-Euro 필터: 느릴 땐 떨림 제거, 빠를 땐 지연 최소화 ----------
export class OneEuro {
  constructor(minCut = 2.5, beta = 0.01) { this.minCut = minCut; this.beta = beta; this.x = null; this.dx = 0; }
  static alpha(cut, dt) { const tau = 1 / (2 * Math.PI * cut); return 1 / (1 + tau / dt); }
  filter(v, dt) {
    if (this.x === null) { this.x = v; return v; }
    dt = Math.max(dt, 1e-3);
    const rate = (v - this.x) / dt;
    this.dx += (rate - this.dx) * OneEuro.alpha(1.0, dt);
    const cut = this.minCut + this.beta * Math.abs(this.dx);
    this.x += (v - this.x) * OneEuro.alpha(cut, dt);
    return this.x;
  }
}

function newHand(t) {
  return {
    id: nextId++, x: 0, y: 0,           // 현재 커서 (제스처에 맞춰 위치가 바뀜)
    tipX: 0, tipY: 0,                    // 검지 끝
    pinchX: 0, pinchY: 0,                // 엄지-검지 중간
    palmX: 0, palmY: 0,                  // 손바닥 중심
    openX: 0, openY: 0,                  // 잡기 직전(편 상태)의 커서 위치 → 집을 물체 선택에 사용
    gesture: 'open',                     // 'open' | 'fist' | 'pinch'
    pinching: false, fist: false, shape: 'open', peace: false, peaceN: 0, peaceNow: false, // shape: 화면에 그릴 손 모양 ('open'|'fist'|'pinch'|'peace')
    grab: false, grabDown: false, grabUp: false, // 잡기 = 주먹 또는 집기
    pinchDown: false, pinchUp: false, pinching_: false,
    curl: 2, pd: 1,                      // 디버그용: 손가락 굽힘 평균, 집기 비율
    label: '', seen: t, fresh: false,
    fx: [0, 0, 0, 0, 0, 0].map(() => new OneEuro()),
    pending: null, pendingN: 0,          // 제스처 디바운스
  };
}

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const mapAxis = (v) => Math.max(0, Math.min(1, (v - input.range.lo) / (input.range.hi - input.range.lo)));

// 편 손/주먹/집기 분류 (3D 월드 좌표라 손 방향·카메라 각도와 무관)
function classify(h, wl) {
  const wrist = wl[0];
  let sum = 0;
  for (const [tip, mcp] of [[8, 5], [12, 9], [16, 13], [20, 17]]) sum += dist3(wl[tip], wrist) / (dist3(wl[mcp], wrist) || 1e-3);
  h.curl = sum / 4;                              // 편 손 ≈ 1.9, 주먹 ≈ 1.0
  const palm = dist3(wl[0], wl[9]) || 1e-3;
  h.pd = dist3(wl[4], wl[8]) / palm;             // 엄지-검지 거리 비율
  // 히스테리시스: 켜는 기준과 끄는 기준을 다르게
  const fist = h.fist ? h.curl < 1.55 : h.curl < 1.32;
  const pinch = !fist && (h.pinching ? h.pd < 0.55 : h.pd < 0.34) && h.curl > 1.45; // 주먹이 아닐 때만 집기
  // 브이(가위): 검지·중지는 펴고, 약지·새끼는 접음 (그림 표시용, 잡기에는 영향 없음)
  const ext = (tip, mcp) => dist3(wl[tip], wrist) / (dist3(wl[mcp], wrist) || 1e-3);
  h.peaceNow = !fist && !pinch && ext(8, 5) > 1.5 && ext(12, 9) > 1.5 && ext(16, 13) < 1.4 && ext(20, 17) < 1.4;
  return fist ? 'fist' : pinch ? 'pinch' : 'open';
}

function applyGesture(h, g) {
  // 2프레임 연속 같은 결과여야 상태 변경 (순간 오인식 방지)
  if (g === h.gesture) { h.pending = null; h.pendingN = 0; return; }
  if (g === h.pending) h.pendingN++; else { h.pending = g; h.pendingN = 1; }
  if (h.pendingN >= 2) { h.gesture = g; h.pending = null; h.pendingN = 0; }
}

function finish(h) {
  h.fist = h.gesture === 'fist'; h.pinching = h.gesture === 'pinch';
  const grab = h.fist || h.pinching;
  h.grabDown = grab && !h.grab; h.grabUp = !grab && h.grab; h.grab = grab;
  h.pinchDown = h.grabDown; h.pinchUp = h.grabUp; // 이전 코드 호환
  h.peaceN = h.peaceNow ? Math.min(6, (h.peaceN || 0) + 1) : Math.max(0, (h.peaceN || 0) - 1); // 브이도 깜빡이지 않게 3프레임 확인
  h.peace = !h.grab && (h.peace ? h.peaceN > 0 : h.peaceN >= 3);
  h.shape = h.fist ? 'fist' : h.pinching ? 'pinch' : h.peace ? 'peace' : 'open';
  // 커서 위치: 편 손=검지 끝, 집기=엄지·검지 중간, 주먹=손바닥 중심
  if (h.fist) { h.x = h.palmX; h.y = h.palmY; } else if (h.pinching) { h.x = h.pinchX; h.y = h.pinchY; } else { h.x = h.tipX; h.y = h.tipY; }
  if (!grab) { h.openX = h.x; h.openY = h.y; }
}

export function updateHands(now) {
  const t = now / 1000;
  for (const h of input.hands) { h.grabDown = false; h.grabUp = false; h.pinchDown = false; h.pinchUp = false; }

  if (input.mode === 'mouse') {
    let h = input.hands[0];
    if (!h) { h = newHand(t); h.id = 'mouse'; input.hands = [h]; }
    h.tipX = h.pinchX = h.palmX = mouse.x; h.tipY = h.pinchY = h.palmY = mouse.y; h.seen = t;
    h.gesture = mouse.down || mouse.tap ? 'pinch' : 'open'; mouse.tap = false; finish(h);
    return;
  }
  if (input.mode !== 'camera' || !landmarker || input.bodyMode) return;
  const v = input.video;
  if (v.readyState < 2 || v.currentTime === lastVideoTime) return;
  if (now - lastDetAt < Math.min(70, stats.ms * 1.5)) return; // 인식이 느린 PC에서는 인식 횟수를 줄여 화면이 멈칫하지 않게 함
  lastDetAt = now;
  const dtv = lastVideoTime < 0 ? 1 / 30 : Math.min(0.1, Math.abs(v.currentTime - lastVideoTime) || 1 / 30);
  lastVideoTime = v.currentTime;
  statFrame(v, now); const t0 = performance.now();
  const res = landmarker.detectForVideo(v, now); statDetect(performance.now() - t0, res.landmarks && res.landmarks.length > 0);
  const used = new Set();
  res.landmarks.forEach((lm, i) => {
    const wl = res.worldLandmarks[i];
    const X = (n) => (1 - mapAxis(n.x)) * W, Y = (n) => mapAxis(n.y) * H; // 거울 모드
    const tx = X(lm[8]), ty = Y(lm[8]);
    const px = (X(lm[4]) + X(lm[8])) / 2, py = (Y(lm[4]) + Y(lm[8])) / 2;
    let cx = 0, cy = 0; for (const k of [0, 5, 9, 13, 17]) { cx += X(lm[k]); cy += Y(lm[k]); } cx /= 5; cy /= 5;
    let best = null, bd = 1e9;
    for (const h of input.hands) { if (used.has(h)) continue; const d = Math.hypot(h.palmX - cx, h.palmY - cy); if (d < bd) { bd = d; best = h; } }
    if (!best || bd > 700) { best = newHand(t); best.tipX = tx; best.tipY = ty; best.pinchX = px; best.pinchY = py; best.palmX = cx; best.palmY = cy; best.openX = tx; best.openY = ty; input.hands.push(best); }
    used.add(best);
    const f = best.fx;
    best.tipX = f[0].filter(tx, dtv); best.tipY = f[1].filter(ty, dtv);
    best.pinchX = f[2].filter(px, dtv); best.pinchY = f[3].filter(py, dtv);
    best.palmX = f[4].filter(cx, dtv); best.palmY = f[5].filter(cy, dtv);
    const hc = res.handednesses?.[i]?.[0]?.categoryName;
    best.label = hc === 'Left' ? 'Right' : 'Left'; // 영상이 반전되므로 뒤집기
    best.seen = t;
    { const raw = Math.atan2(Y(lm[9]) - Y(lm[0]), X(lm[9]) - X(lm[0])); // 손이 향한 방향 (칼의 기본 방향용)
      if (best.armAng === undefined) best.armAng = raw; else { let d = (raw - best.armAng) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; best.armAng += d * 0.3; } }
    applyGesture(best, classify(best, wl));
    finish(best);
  });
  // 오래 안 보인 손 제거. 잡고 있었다면 놓기 이벤트 발생
  for (const h of input.hands) if (t - h.seen >= GRACE && h.grab) { h.gesture = 'open'; finish(h); }
  input.hands = input.hands.filter(h => t - h.seen < GRACE);
}
