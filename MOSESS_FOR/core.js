// 공용 코어: 캔버스, 효과음, 파티클, 그리기 도우미
export const W = 1920, H = 1080;
export const canvas = document.getElementById('c');
export const ctx = canvas.getContext('2d');
// 화면 채우기: 게임은 늘 1920×1080 안에서 진행하고, 화면이 더 길거나 높으면 둘레(mx, my)만큼 도화지를 넓혀 배경을 이어 그림
export const stage = { mx: 0, my: 0 };
export function fitStage() {
  const r = innerWidth / Math.max(1, innerHeight); let mx = 0, my = 0;
  if (r > W / H) mx = Math.min(460, Math.round((H * r - W) / 2)); else if (r >= 1.2) my = Math.round((W / r - H) / 2); // 세로로 든 휴대폰은 채우지 않음
  if (canvas.width !== W + mx * 2 || canvas.height !== H + my * 2) { canvas.width = W + mx * 2; canvas.height = H + my * 2; }
  stage.mx = mx; stage.my = my; ctx.setTransform(1, 0, 0, 1, mx, my);
}
fitStage();
// 화면 전체를 덮는 색(피격 번쩍임·어둡게 깔기 등)은 넓힌 부분까지 덮음
const fillRect0 = ctx.fillRect.bind(ctx);
ctx.fillRect = (x, y, w, h) => {
  if (x <= 0 && x + w >= W) { x -= stage.mx; w += stage.mx * 2; }
  if (y <= 0 && y + h >= H) { y -= stage.my; h += stage.my * 2; }
  fillRect0(x, y, w, h);
};
// 배경을 원래 자리에 그리고, 넓힌 둘레는 거울처럼 뒤집어 이어 붙임(이음매가 보이지 않음)
export function drawWide(g, im, x, y, w, h) {
  const { mx, my } = stage;
  for (const sx of mx ? [0, -1, 1] : [0]) for (const sy of my ? [0, -1, 1] : [0]) {
    g.save(); if (sx) { g.translate(sx < 0 ? 0 : W * 2, 0); g.scale(-1, 1); } if (sy) { g.translate(0, sy < 0 ? 0 : H * 2); g.scale(1, -1); }
    if (sx || sy) { g.beginPath(); g.rect(sx ? (sx < 0 ? 0 : W - mx) : 0, sy ? (sy < 0 ? 0 : H - my) : 0, sx ? mx : W, sy ? my : H); g.clip(); }
    g.drawImage(im, x, y, w, h); g.restore();
  }
}

// ---------- 효과음 (WebAudio 합성, 파일 불필요) ----------
let ac = null;
export const audioCtx = () => ac;
// 녹음된 효과음(wav): 한 번 불러 두었다가 필요할 때 재생. 아직 못 불러왔으면 false를 돌려줘서 기존 합성음으로 대신할 수 있음
const samples = {};
async function loadSample(name) {
  if (samples[name] !== undefined || !ac) return; samples[name] = null;
  try { const r = await fetch('assets/' + name + '.wav'); samples[name] = await ac.decodeAudioData(await r.arrayBuffer()); } catch (e) { samples[name] = false; console.warn('효과음을 못 불러왔어요', name, e); }
}
export function playSample(name, vol = 1, rate = 1) {
  if (!ac) return false; const buf = samples[name];
  if (!buf) { loadSample(name); return false; }
  const src = ac.createBufferSource(), gn = ac.createGain(); src.buffer = buf; src.playbackRate.value = rate; gn.gain.value = vol; src.connect(gn); gn.connect(ac.destination); src.start(); return true;
}
export function unlockAudio() {
  if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state === 'suspended') ac.resume();
  loadSample('sfx_bat_hit'); loadSample('sfx_ball_throw'); loadSample('sfx_cow_moo'); // 야구: 치는 소리 · 던지는 소리 / 달리기: 소 울음
}
export function tone(f, t0, dur, type = 'sine', vol = 0.2, f2) {
  if (!ac) return;
  const t = ac.currentTime + t0;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
// 잡음 기반 효과음(휙 소리): 대역 필터를 위로 쓸어 올려 바람 가르는 느낌
let nbuf = null;
function noiseBurst(dur, vol, f0, f1) {
  if (!ac) return;
  if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime, s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = nbuf; bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(bp).connect(g).connect(ac.destination); s.start(t); s.stop(t + dur + 0.02);
}
function getNbuf() {
  if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return nbuf;
}
// flutter: 0~1, 클수록 소리 크기가 불규칙하게 출렁임(불꽃이 일렁이는 느낌)
function noiseShape(dur, vol, type, f0, f1, flutter = 0, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = getNbuf(); fl.type = type; fl.Q.value = 0.8;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
  if (flutter) for (let u = t + dur * 0.25 + 0.03; u < t + dur * 0.9; u += 0.03) g.gain.linearRampToValueAtTime(vol * (1 - flutter * Math.random()), u);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl).connect(g).connect(ac.destination); src.start(t, Math.random() * 0.1); src.stop(t + dur + 0.02);
}
// 불 소리: 화르륵(낮은 바람이 일렁임) + 쉭(불꽃 갈라짐) + 타닥타닥(짧은 잡음이 불규칙하게) / 맞을 때는 '퍽' 하고 불이 붙음
function fireSound(k, hit) {
  noiseShape(hit ? 0.42 : 0.34 + 0.2 * k, hit ? 0.24 : 0.1 + 0.18 * k, 'lowpass', hit ? 600 : 500, hit ? 1800 : 1500, 0.6);
  noiseShape(0.28, hit ? 0.1 : 0.05 + 0.08 * k, 'bandpass', 1200, 3000, 0.3, 0.02);
  if (hit) tone(110, 0, 0.2, 'sine', 0.2, 45);
  const n = hit ? 16 : 10 + Math.round(8 * k), span = hit ? 0.4 : 0.35;
  for (let i = 0; i < n; i++) noiseShape(0.012 + Math.random() * 0.025, 0.05 + Math.random() * 0.1, 'bandpass', 1500 + Math.random() * 4500, 1200 + Math.random() * 3000, 0, Math.random() * span);
}
const nbufs = new WeakMap();
function noiseOf(ctx) { let b = nbufs.get(ctx); if (!b) { b = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; nbufs.set(ctx, b); } return b; }
// 메아리 통로: 소리가 반복되며 점점 어두워지고 흩어지는 공간감. input에 소리를 연결하면 됨
function echoBus(ctx, dest, delay, feedback, wet, gain = 1, lpFreq = 3500) {
  const input = ctx.createGain(), dry = ctx.createGain(), wetG = ctx.createGain(), dl = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
  input.gain.value = gain; dry.gain.value = 0.9; wetG.gain.value = wet; dl.delayTime.value = delay; fb.gain.value = feedback; lp.type = 'lowpass'; lp.frequency.value = lpFreq;
  input.connect(dry); dry.connect(dest); input.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wetG); wetG.connect(dest);
  return { input, cleanup: () => { try { input.disconnect(); dl.disconnect(); lp.disconnect(); } catch (e) { /* 이미 정리됨 */ } } };
}
// 영혼의 검: 스산한 바람 + 차갑고 맑은 휘파람(목소리가 아닌 순수한 음) + 메아리. 맞을 때는 얼음 같은 '슝~' 내려가는 소리
// ctx/dest/t는 소리 크기를 가상 렌더링으로 재 보기 위한 것 (평소에는 기본값)
export function soulSound(k, hit, ctx = ac, dest = ctx && ctx.destination, t = ctx && ctx.currentTime) {
  if (!ctx) return;
  const dur = hit ? 0.55 : 0.5 + 0.3 * k, bus = echoBus(ctx, dest, 0.2, 0.5, 0.6, SOUL_GAIN * (hit ? 0.79 : 1));
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseOf(ctx); bp.type = 'bandpass'; bp.Q.value = 1.5;
  bp.frequency.setValueAtTime(hit ? 2600 : 500, t); bp.frequency.exponentialRampToValueAtTime(hit ? 700 : 2200, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(hit ? 0.2 : 0.12 + 0.1 * k, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(bus.input); src.start(t, Math.random() * 0.1); src.stop(t + dur + 0.05);
  for (const [mult, vol] of [[1, 0.1], [1.5, 0.045]]) { // 맑은 순음: 올라갔다 내려감(휘두름) / 내려감(맞음)
    const o = ctx.createOscillator(), og = ctx.createGain(), base = (hit ? 1300 : 760 + 240 * k) * mult;
    o.type = 'sine'; o.frequency.setValueAtTime(base * (hit ? 1 : 0.8), t);
    if (hit) o.frequency.exponentialRampToValueAtTime(base * 0.45, t + dur);
    else { o.frequency.exponentialRampToValueAtTime(base * 1.15, t + dur * 0.4); o.frequency.exponentialRampToValueAtTime(base * 0.7, t + dur); }
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(vol * (hit ? 1.6 : 1), t + dur * 0.25); og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(og); og.connect(bus.input); o.start(t); o.stop(t + dur + 0.05);
  }
  if (ctx === ac) setTimeout(bus.cleanup, (dur + 2.5) * 1000);
}
// 혼돈의 검: 몽환적인 짧은 멜로디. 부드러운 음들이 올라가거나 내려가고, 따뜻한 화음 위로 메아리가 길게 번짐. 휘두를 때마다 높이가 조금씩 다름
const DREAM = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16]; // 몽환적인 음계(리디안), 반음 간격
export function dreamSound(k, hit, ctx = ac, dest = ctx && ctx.destination, t = ctx && ctx.currentTime) {
  if (!ctx) return;
  const bus = echoBus(ctx, dest, 0.27, 0.55, 0.65, DREAM_GAIN * (hit ? 0.75 : 1)), root = 392 * Math.pow(2, (Math.floor(Math.random() * 4) * 2 - 2) / 12);
  const n = hit ? 5 : 3 + Math.round(2 * k), step = hit ? 0.045 : 0.085, up = Math.random() < 0.5, rel = hit ? 0.9 : 0.7;
  for (let i = 0; i < n; i++) {
    const idx = up ? i * 2 : (n - 1 - i) * 2, f = root * Math.pow(2, DREAM[idx % DREAM.length] / 12) * (idx >= DREAM.length ? 2 : 1), tt = t + i * step;
    for (const detune of [-7, 7]) { // 살짝 어긋난 두 음이 겹쳐 반짝이는 느낌
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = detune;
      g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(hit ? 0.1 : 0.07, tt + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, tt + rel);
      o.connect(g); g.connect(bus.input); o.start(tt); o.stop(tt + rel + 0.05);
    }
  }
  [1, 1.5, 2.25].forEach((m) => { // 깔리는 따뜻한 화음
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = root * m / 2; lp.type = 'lowpass'; lp.frequency.value = 1100;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + (hit ? 1.1 : 0.9));
    o.connect(lp); lp.connect(g); g.connect(bus.input); o.start(t); o.stop(t + 1.2);
  });
  if (ctx === ac) setTimeout(bus.cleanup, 4000);
}
// 마검(악마의 검): 낮고 거친 으르렁. 톱니 소리를 낮게 깔아 찌그러뜨리고, 어울리지 않는 두 음(증4도)을 겹쳐 불길하게. 떨림으로 '그르르' 울림. 맞을 때는 음이 급히 떨어지는 포효 + 낮은 폭발음
function distCurve(amount) { const n = 256, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (3 + amount) * x * 20 * Math.PI / 180 / (Math.PI + amount * Math.abs(x)); } return c; }
export function demonSound(k, hit, ctx = ac, dest = ctx && ctx.destination, t = ctx && ctx.currentTime) {
  if (!ctx) return;
  const dur = hit ? 0.75 : 0.45 + 0.25 * k, bus = echoBus(ctx, dest, 0.13, 0.4, 0.45, DEMON_GAIN * (hit ? 0.7 : 1), 1800);
  const shaper = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), amp = ctx.createGain(), env = ctx.createGain(), lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  shaper.curve = distCurve(hit ? 60 : 35); lp.type = 'lowpass'; lp.frequency.value = hit ? 1400 : 900; lp.Q.value = 3;
  amp.gain.value = 0.5; lfo.frequency.value = hit ? 55 : 38; lfoG.gain.value = 0.45; lfo.connect(lfoG); lfoG.connect(amp.gain); // 떨림: 으르렁
  env.gain.setValueAtTime(0.0001, t); env.gain.linearRampToValueAtTime(hit ? 0.9 : 0.6, t + 0.04); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  shaper.connect(lp); lp.connect(amp); amp.connect(env); env.connect(bus.input);
  const base = hit ? 210 : 100 + 20 * k;
  for (const [m, vol] of [[1, 0.5], [1.414, 0.35], [0.5, 0.45]]) { // 주음 + 어울리지 않는 음 + 아래 옥타브
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * m, t); o.frequency.exponentialRampToValueAtTime(base * m * 0.45, t + dur);
    g.gain.value = vol; o.connect(g); g.connect(shaper); o.start(t); o.stop(t + dur + 0.05);
  }
  lfo.start(t); lfo.stop(t + dur + 0.05);
  const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); // 거친 숨소리
  src.buffer = noiseOf(ctx); bp.type = 'bandpass'; bp.Q.value = 1; bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(250, t + dur);
  ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(hit ? 0.25 : 0.14, t + 0.06); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(ng); ng.connect(bus.input); src.start(t, Math.random() * 0.1); src.stop(t + dur + 0.05);
  const sub = ctx.createOscillator(), sg = ctx.createGain(); // 낮은 울림
  sub.type = 'sine'; sub.frequency.setValueAtTime(hit ? 70 : 55, t); sub.frequency.exponentialRampToValueAtTime(30, t + dur);
  sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(hit ? 0.6 : 0.4, t + 0.03); sg.gain.exponentialRampToValueAtTime(0.0001, t + dur); sub.connect(sg); sg.connect(bus.input); sub.start(t); sub.stop(t + dur + 0.05);
  if (ctx === ac) setTimeout(bus.cleanup, (dur + 2) * 1000);
}
// 천사의 검: 성가대 같은 맑은 화음(장화음 + 옥타브)이 천천히 커졌다 사라지고, 그 위로 종소리가 반짝이며 차례로 올라감. 숨결 같은 반짝임과 긴 메아리. 맞을 때는 종소리가 한꺼번에 울림
export function angelSound(k, hit, ctx = ac, dest = ctx && ctx.destination, t = ctx && ctx.currentTime) {
  if (!ctx) return;
  const root = hit ? 659 : 523, dur = hit ? 1.0 : 0.7 + 0.3 * k, bus = echoBus(ctx, dest, 0.3, 0.55, 0.7, ANGEL_GAIN * (hit ? 0.7 : 1), 7000);
  for (const m of [1, 1.25, 1.5, 2]) for (const dt of [-5, 5]) { // 성가대 화음: 살짝 어긋난 두 음씩, 은은하게 떨림
    const o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), vg = ctx.createGain();
    o.type = 'sine'; o.frequency.value = root * m; o.detune.value = dt; v.frequency.value = 5.2; vg.gain.value = 6; v.connect(vg); vg.connect(o.detune);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(hit ? 0.07 : 0.05, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus.input); o.start(t); v.start(t); o.stop(t + dur + 0.05); v.stop(t + dur + 0.05);
  }
  (hit ? [1, 1.25, 1.5, 2, 2.5] : [1, 1.25, 1.5, 2]).forEach((m, i) => { // 종소리: 기본음 + 종 특유의 어긋난 배음
    const tt = t + i * (hit ? 0.04 : 0.06);
    for (const [r, vol, dec] of [[1, 0.09, 0.9], [2.76, 0.035, 0.45], [5.4, 0.018, 0.22]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = root * 2 * m * r;
      g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(vol * (hit ? 1.4 : 1), tt + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, tt + dec * (hit ? 1.3 : 1));
      o.connect(g); g.connect(bus.input); o.start(tt); o.stop(tt + dec * 1.3 + 0.05);
    }
  });
  const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), ng = ctx.createGain(); // 숨결 같은 반짝임
  src.buffer = noiseOf(ctx); hp.type = 'highpass'; hp.frequency.value = 6000;
  ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.03, t + 0.15); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  src.connect(hp); hp.connect(ng); ng.connect(bus.input); src.start(t, Math.random() * 0.1); src.stop(t + 0.65);
  if (ctx === ac) setTimeout(bus.cleanup, (dur + 3) * 1000);
}
let SOUL_GAIN = 2, DREAM_GAIN = 1.4, DEMON_GAIN = 1, ANGEL_GAIN = 1; // 소리 크기 보정값 (가상 렌더링으로 잰 값으로 맞춤)
export const sfx = {
  kang() { // 깡! 알루미늄 배트로 시원하게 때리는 소리: 짧고 날카로운 딱 소리 + 금속관의 맑은 울림(배음이 정수배가 아님) + 묵직한 몸통 소리
    const r = 0.94 + Math.random() * 0.12;
    noiseBurst(0.018, 0.5, 4500, 9000); noiseBurst(0.06, 0.18, 2500, 5000);
    [[1, 0.34, 0.26], [2.76, 0.22, 0.17], [5.4, 0.14, 0.11], [8.9, 0.09, 0.07]].forEach(([m, d, v]) => tone(980 * r * m, 0, d, 'sine', v));
    tone(1040 * r, 0, 0.5, 'triangle', 0.06); // 울림이 길게 남는 부분
    tone(190 * r, 0, 0.14, 'sine', 0.32, 80); // 묵직한 퍽
  },
  glass() { // 쨍그랑: 날카로운 균열 소리 + 유리 파편이 떨어지는 높은 소리들
    noiseBurst(0.07, 0.38, 8000, 2500); noiseBurst(0.45, 0.22, 7000, 2200);
    for (let i = 0; i < 12; i++) tone(2800 + Math.random() * 5200, Math.random() * 0.45, 0.14, 'triangle', 0.04 + Math.random() * 0.05, 1800 + Math.random() * 2000);
    tone(180, 0, 0.12, 'square', 0.12, 70);
  },
  // 검마다 다른 소리: 휘두르는 소리 / 맞는 소리 (용사·영혼·불·혼돈·악마·천사)
  swordSwing(kind, speed) {
    const k = Math.min(1, Math.max(0, (speed - 650) / 1800)), r = Math.random;
    if (kind === 'soul') soulSound(k, false); // 스산한 바람 + 맑은 휘파람 + 메아리
    else if (kind === 'fire') fireSound(k, false); // 화르륵 + 타닥타닥
    else if (kind === 'chaos') dreamSound(k, false); // 몽환적인 멜로디 + 메아리
    else if (kind === 'demon') demonSound(k, false); // 낮고 거친 으르렁
    else if (kind === 'angel') angelSound(k, false); // 성가대 화음 + 종소리
    else noiseBurst(0.16 + 0.1 * k, 0.07 + 0.16 * k, 700 + 500 * k, 2600 + 1800 * k); // 용사의 검: 기본 휙
  },
  swordHit(kind) {
    if (kind === 'soul') soulSound(1, true); // 맞을 때: 얼음 같은 '슝~' 내려가는 소리
    else if (kind === 'fire') fireSound(1, true); // 퍽 + 화르륵 + 타닥타닥
    else if (kind === 'chaos') dreamSound(1, true); // 맞을 때: 반짝이는 화음
    else if (kind === 'demon') demonSound(1, true); // 포효 + 낮은 폭발음
    else if (kind === 'angel') angelSound(1, true); // 종소리가 한꺼번에
    else tone(170, 0, 0.12, 'square', 0.14, 60);
  },
  swoosh(speed) { const k = Math.min(1, Math.max(0, (speed - 650) / 1800)); noiseBurst(0.16 + 0.1 * k, 0.07 + 0.16 * k, 700 + 500 * k, 2600 + 1800 * k); },
  grab() { tone(500, 0, .08, 'triangle', .15, 800); },
  drop() { tone(300, 0, .12, 'sine', .2, 150); },
  pop() { tone(700, 0, .1, 'square', .08, 1400); },
  click() { tone(600, 0, .06, 'sine', .15, 900); },
  slice() { tone(1400, 0, .14, 'sawtooth', .05, 260); tone(900, 0.02, .1, 'triangle', .08, 200); },
  hit() { tone(170, 0, .12, 'square', .14, 60); },
  kick() { tone(120, 0, .16, 'sine', .4, 42); },
  hat() { tone(7000, 0, .04, 'square', .03); },
  tick() { tone(900, 0, .04, 'square', .05); },
  good() { [523, 659, 784].forEach((f, i) => tone(f, i * .09, .2, 'triangle', .2)); },
  bad() { tone(220, 0, .25, 'sawtooth', .1, 110); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .1, .3, 'triangle', .22)); },
};

// ---------- 파티클 ----------
const parts = [];
export function burst(x, y, color = '#ffd84a', n = 24, speed = 500) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 100, life: 0.6 + Math.random() * 0.6, max: 1.2, color, r: 5 + Math.random() * 9 });
  }
}
export function floatText(x, y, str, color = '#fff') {
  parts.push({ x, y, vx: 0, vy: -90, life: 1.0, max: 1.0, text: str, color, r: 0 });
}
export function updateParticles(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; if (!p.text && p.grav !== false) p.vy += 900 * dt; if (p.vr) p.rot += p.vr * dt;
  }
}
export function drawParticles(g) {
  for (const p of parts) {
    g.globalAlpha = Math.max(0, Math.min(1, p.life / 0.5));
    if (p.spr) { const i = p.hue ? tinted(p.spr, p.hue) : img(p.spr); if (i) { const w0 = i.width || i.naturalWidth, h0 = i.height || i.naturalHeight, s = (1 + (1 - p.life / p.max) * (p.grow || 0)) * p.size / h0; g.save(); g.translate(p.x, p.y); g.rotate(p.rot || 0); g.drawImage(i, -w0 * s / 2, -h0 * s / 2, w0 * s, h0 * s); g.restore(); } }
    else if (p.text) { text(g, p.text, p.x, p.y, 54, p.color, 'center', 900); }
    else { g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
}

// ---------- 이미지 에셋 (없으면 조용히 건너뜀) ----------
const imgs = {};
export function img(name) {
  if (!imgs[name]) { const i = new Image(); i.src = 'assets/' + name + '.webp'; imgs[name] = i; }
  const i = imgs[name]; return i.complete && i.naturalWidth ? i : null;
}
// 로딩 화면용: 지금까지 요청한 그림 중 몇 개를 다 불러왔는지 (실패한 것도 끝난 것으로 셈)
export function imgProgress() { const all = Object.values(imgs); return { done: all.filter(i => i.complete).length, total: all.length }; }
// 마스코트: 발 위치(x, y)를 기준으로 높이 h에 맞춰 그림. 살짝 통통 튀는 움직임
export function mascot(g, pose, x, y, h, t = 0, bounce = 10) {
  const i = img(/^(gm_|obj_|mascot_|boss_|mon_|sword_|fruit_|friend_|moogoong_|chr_)/.test(pose) ? pose : 'mascot_' + pose); if (!i) return;
  const w = i.naturalWidth * h / i.naturalHeight, bob = Math.abs(Math.sin(t * 3)) * bounce;
  g.save(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, y - 4, w * 0.32, h * 0.04, 0, 0, 7); g.fill(); g.restore();
  g.drawImage(i, x - w / 2, y - h - bob, w, h);
}
for (const p of ['base', 'happy', 'sad', 'cheer']) img('mascot_' + p); // 미리 로드
for (const p of ['village', 'sky', 'playground', 'space', 'dungeon', 'bossarena', 'mole', 'road', 'gym', 'baseball', 'moogoong', 'circus', 'island', 'night', 'board', 'nightsky', 'stadium', 'mathvillage', 'main', 'pasture']) img('bg_' + p);
for (const f of ['strawberry', 'grape', 'watermelon', 'pineapple', 'blueberry', 'pomegranate']) for (const k of ['', '_cut', '_piece']) img('fruit_' + f + k);
for (const m of ['slime', 'slime2', 'goblin', 'skeleton', 'bat', 'spider', 'ghost', 'lich', 'mimic', 'golem']) for (const s of ['idle', 'hit', 'dead']) img('mon_' + m + '_' + s);
for (const p of ['boss_idle', 'boss_attack', 'boss_dead', 'sword_hero', 'sword_soul', 'sword_fire', 'sword_chaos', 'sword_demon', 'sword_angel']) img(p);
for (const p of ['monster', 'monster_hit', 'balloons', 'balloon_pop', 'apple', 'kiwi', 'orange', 'apple_half', 'apple_slice', 'apple_wedge', 'apple_cut', 'kiwi_half', 'kiwi_slice', 'orange_slice', 'knife', 'smoke', 'square', 'circle', 'triangle', 'shatter_square', 'shatter_circle', 'shatter_triangle']) img('obj_' + p);
// 색조 변형: 같은 그림을 다른 색으로 (캐시)
const tintCache = {};
export function tinted(name, deg) {
  const base = img(name); if (!base) return null;
  const k = name + '|' + Math.round(deg);
  if (!tintCache[k]) { const c = document.createElement('canvas'); c.width = base.naturalWidth; c.height = base.naturalHeight; const x = c.getContext('2d'); x.filter = 'hue-rotate(' + deg + 'deg)'; x.drawImage(base, 0, 0); tintCache[k] = c; }
  return tintCache[k];
}
// 중심 (cx,cy)에 높이 h로 그리기. opt: {rot, hue}
export function sprite(g, name, cx, cy, h, opt = {}) {
  const i = opt.hue ? tinted(name, opt.hue) : img(name); if (!i) return false;
  const w0 = i.width || i.naturalWidth, h0 = i.height || i.naturalHeight, w = w0 * h / h0;
  g.save(); g.translate(cx, cy); if (opt.rot) g.rotate(opt.rot); g.drawImage(i, -w / 2, -h / 2, w, h); g.restore(); return true;
}
// 한 장면 효과(부서짐·터짐): 커지면서 사라짐
export function fx(name, x, y, size, hue = 0, life = 0.5) {
  parts.push({ x, y, vx: 0, vy: 0, life, max: life, spr: name, size, hue, grow: 0.35, grav: false });
}
// 조각 흩뿌리기 (과일 쪼개짐 등)
export function spriteBurst(names, x, y, n = 12, speed = 650, size = 90) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + rand(-1.2, 1.2), s = speed * rand(0.4, 1);
    parts.push({ x: x + rand(-60, 60), y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(1.0, 1.6), max: 1.6, spr: names[i % names.length], size: size * rand(0.7, 1.1), rot: rand(0, 6), vr: rand(-6, 6) });
  }
}
for (let i = 1; i <= 10; i++) img('friend_' + i);
img('obj_baseball'); for (let i = 1; i <= 6; i++) img('obj_decoy_' + i); img('obj_bat'); for (const sh of ['open', 'fist', 'peace', 'pinch']) for (const sd of ['L', 'R']) img('hand_' + sh + '_' + sd); for (const n of ['win', 'ok', 'sad', 'base', 'cat_move', 'cat_brain', 'cat_reflex', 'ninja', 'boss', 'mission', 'rhythm', 'fruittime', 'ball', 'run', 'run_jump', 'run_duck', 'wall', 'paddle', 'math', 'sort', 'memory', 'pattern', 'number', 'shadow', 'odd', 'comp', 'seq', 'catch', 'mole', 'signal', 'flash', 'star', 'opp', 'clap', 'tap']) img('chr_' + n); img('obj_cow'); img('obj_fence'); img('moogoong_back'); img('moogoong_turn');
for (const p of ['run', 'math', 'buzzer', 'trophy', 'dumbbell', 'board']) img('gm_' + p);
// 맞았을 때: 균열 이미지를 화면 맨 위에 한 번에 띄우고(0.2초 유지) 서서히 사라지게 함 + 쨍그랑 소리
let hitT = 0; const HIT_DUR = 1.0;
img('fx_damaged'); for (let i = 1; i <= 3; i++) img('fx_circle_' + i); img('chr_mage'); img('chr_warrior'); // 필살기 마법진 3겹
for (let i = 0; i < 20; i++) { img('obj_bln_' + i); img('obj_bln_' + i + '_pop'); } // 풍선 20가지와 터지는 그림
export function hitScreen() { hitT = HIT_DUR; sfx.glass(); }
export function drawHitScreen(g, dt) {
  if (hitT <= 0) return;
  hitT = Math.max(0, hitT - dt);
  const i = img('fx_damaged'); if (!i) return;
  const hold = 0.2, a = hitT > HIT_DUR - hold ? 1 : Math.max(0, hitT / (HIT_DUR - hold));
  g.save(); g.globalAlpha = a; g.drawImage(i, -stage.mx, -stage.my, W + stage.mx * 2, H + stage.my * 2); g.restore();
}
// 중심 기준으로 높이 h에 맞춰 이미지 그리기. 없으면 false
export function drawImg(g, name, cx, cy, h) {
  const i = img(name); if (!i) return false;
  g.drawImage(i, cx - i.naturalWidth * h / i.naturalHeight / 2, cy - h / 2, i.naturalWidth * h / i.naturalHeight, h); return true;
}

// ---------- 그리기 도우미 ----------
export function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function text(g, str, x, y, size = 40, color = '#fff', align = 'left', weight = 800) {
  g.font = `${weight} ${size}px "Malgun Gothic","Segoe UI Emoji","Apple SD Gothic Neo",sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(str, x, y);
}
// 글자 너비 측정 (shadowText가 글꼴을 되돌리므로 따로 계산)
export function textW(g, str, size = 40, weight = 900) {
  g.save(); g.font = `${weight} ${size}px "Malgun Gothic","Segoe UI Emoji","Apple SD Gothic Neo",sans-serif`;
  const w = g.measureText(str).width; g.restore(); return w;
}
export function shadowText(g, str, x, y, size, color, align = 'center', weight = 900) {
  g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 5;
  text(g, str, x, y, size, color, align, weight); g.restore();
}
export function star(g, x, y, R, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.45 : R, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = fill; g.fill();
}
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
