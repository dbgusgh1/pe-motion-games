// 전신(자세) 인식: MediaPipe PoseLandmarker. 동작 미션에서만 켬(노트북 부담을 줄이기 위해).
import { PoseLandmarker, FilesetResolver } from './lib/vision_bundle.mjs';
import { W, H } from './core.js';
import { input, statFrame, statDetect, stats, cam } from './hand.js';

export const pose = {
  ready: false,   // 모델 로딩 완료
  active: false,  // true일 때만 매 프레임 인식 실행
  lm: null,       // 정규화 좌표 33점 (카메라 기준, 좌우 반전 전)
  seen: 0,        // 마지막으로 사람이 보인 시각(초)
  status: '',
};

let pl = null, loading = false, lastTime = -1, lastDetAt = -1e9, fileset = null;
const mkPose = (delegate) => PoseLandmarker.createFromOptions(fileset, {
  baseOptions: { modelAssetPath: './models/pose_landmarker_lite.task', delegate },
  runningMode: 'VIDEO', numPoses: 1,
  minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
});
// 인식 방식(GPU/CPU)을 바꿔 다시 만들기. 아직 안 불러왔으면 나중에 초기 설정(cam.delegate)대로 만들어짐
export async function rebuildPose(delegate) {
  if (!pl || !fileset) return;
  try { pl = await mkPose(delegate); } catch (e) { console.warn('포즈 ' + delegate + ' 실패', e); pl = await mkPose('CPU'); }
}

export async function initPose() {
  if (pl || loading) return;
  loading = true; pose.status = '전신 인식 준비 중...';
  try {
    fileset = await FilesetResolver.forVisionTasks('./lib/wasm');
    try { pl = await mkPose(cam.delegate); } catch (e) { console.warn('포즈 ' + cam.delegate + ' 실패, CPU로 전환', e); pl = await mkPose('CPU'); }
    pose.ready = true; pose.status = '';
  } catch (e) { console.error(e); pose.status = '전신 인식을 불러오지 못했어요'; }
  loading = false;
}

export function updatePose(now) {
  if (!pose.active || !pl || input.mode !== 'camera') return;
  const v = input.video;
  statFrame(v, now);
  if (v.readyState < 2 || v.currentTime === lastTime) return;
  if (now - lastDetAt < Math.min(70, stats.ms * 1.5)) return; // 인식이 느린 PC에서는 인식 횟수를 줄여 화면이 멈칫하지 않게 함 (빠른 PC는 영향 없음)
  lastTime = v.currentTime; lastDetAt = now;
  const t0 = performance.now();
  const res = pl.detectForVideo(v, now); statDetect(performance.now() - t0, !!(res.landmarks && res.landmarks[0]));
  const t = now / 1000;
  if (res.landmarks && res.landmarks[0]) { pose.lm = res.landmarks[0]; pose.seen = t; }
  else if (t - pose.seen > 0.5) pose.lm = null;
}

// 화면 좌표(1920x1080, 거울 모드)로 변환. 영상이 화면 전체에 늘려 그려지므로 그대로 대응.
export function joint(i) {
  const p = pose.lm && pose.lm[i]; if (!p) return null;
  return { x: (1 - p.x) * W, y: p.y * H, nx: p.x, ny: p.y, v: p.visibility ?? 1 };
}
export const visible = (...idx) => pose.lm && idx.every(i => pose.lm[i] && (pose.lm[i].visibility ?? 1) > 0.5);

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
export function drawSkeleton(g) {
  if (!pose.lm) return;
  g.save(); g.lineCap = 'round'; g.shadowColor = 'rgba(120,220,255,.9)'; g.shadowBlur = 18;
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 10;
  for (const [a, b] of BONES) {
    const p = joint(a), q = joint(b);
    if (p && q && p.v > 0.5 && q.v > 0.5) { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
  }
  g.shadowBlur = 0;
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = joint(i); if (!p || p.v < 0.5) continue;
    g.fillStyle = i === 15 || i === 16 ? '#ffd43b' : '#6ee7ff'; g.beginPath(); g.arc(p.x, p.y, i === 15 || i === 16 ? 16 : 11, 0, 7); g.fill();
  }
  g.restore();
}
