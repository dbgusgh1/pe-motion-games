// 배경음악: 파일 없이 WebAudio로 합성하는 작은 시퀀서 (드럼 + 베이스 + 리드 + 패드)
import { audioCtx } from './core.js';

const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CH = { maj: [0, 4, 7, 12], min: [0, 3, 7, 12] };
const P = (s) => s.replace(/\s/g, '');

// 16분음표 16칸 = 1마디. lead는 코드 구성음 번호(0~3), -1은 쉼
const TRACKS = {
  menu: { bpm: 100, key: 60, bars: [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']],
    kick: P('x.....x.x.......'), snare: P('........x.......'), hat: P('x.x.x.x.x.x.x.x.'), hv: 0.6, kv: 0.35,
    bass: P('x.....x.x.....x.'), bassType: 'triangle', bassVol: 0.16, bassLen: 2.2,
    lead: [0, -1, 1, -1, 2, -1, 3, -1, 2, -1, 1, -1, 2, -1, 1, -1], lead2: [3, -1, 2, -1, 1, -1, 2, -1, 3, -1, 2, -1, 0, -1, 1, -1], leadType: 'triangle', leadVol: 0.1, pad: 0.03 },
  ninja: { bpm: 126, key: 57, bars: [[0, 'min'], [0, 'min'], [8, 'maj'], [10, 'maj']],
    kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('..x...x...x...x.'), hv: 1, kv: 0.5,
    bass: P('x.x.x.x.x.x.x.x.'), bassType: 'sawtooth', bassVol: 0.09, bassLen: 1.2,
    lead: [0, 2, 1, 3, 0, 2, 1, 3, 2, 3, 2, 1, 2, 1, 0, 1], lead2: [3, 1, 2, 0, 3, 1, 2, 0, 1, 2, 3, 2, 1, 0, 1, 2], leadType: 'square', leadVol: 0.06, pad: 0.025 },
  battle: { bpm: 112, key: 50, bars: [[0, 'min'], [8, 'maj'], [10, 'maj'], [7, 'min']],
    kick: P('x.....x...x.....'), snare: P('....x.......x...'), hat: P('x.x.x.x.x.x.x.x.'), hv: 0.9, kv: 0.55,
    bass: P('x..x..x.x..x..x.'), bassType: 'sawtooth', bassVol: 0.1, bassLen: 1.4,
    lead: [0, -1, -1, 2, -1, -1, 3, -1, 2, -1, -1, 1, -1, -1, 0, -1], lead2: [3, -1, 2, -1, 1, -1, 0, -1, 1, -1, 2, -1, 3, -1, -1, -1], leadType: 'square', leadVol: 0.06, pad: 0.04 },
  boss: { bpm: 142, key: 52, bars: [[0, 'min'], [8, 'maj'], [10, 'maj'], [7, 'maj']],
    kick: P('x..xx..xx..x..x.'), snare: P('....x.......x..x'), hat: P('xxxxxxxxxxxxxxxx'), hv: 0.8, kv: 0.6,
    bass: P('xxxxxxxxxxxxxxxx'), bassType: 'sawtooth', bassVol: 0.08, bassLen: 0.9,
    lead: [0, 2, 3, 2, 0, 2, 3, 2, 1, 3, 2, 3, 1, 3, 2, 1], lead2: [3, 2, 1, 0, 3, 2, 1, 0, 2, 3, 2, 3, 0, 1, 2, 3], leadType: 'square', leadVol: 0.07, pad: 0.045 },
  mission: { bpm: 118, key: 55, bars: [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']],
    kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('.x.x.x.x.x.x.x.x'), hv: 0.9, kv: 0.45,
    bass: P('x.x.x.x.x.x.x.x.'), bassType: 'triangle', bassVol: 0.18, bassLen: 1.4,
    lead: [0, -1, 2, -1, 1, -1, 3, -1, 2, -1, 0, -1, 1, -1, 2, -1], lead2: [3, -1, 1, -1, 2, -1, 0, -1, 3, -1, 2, -1, 1, -1, 0, -1], leadType: 'square', leadVol: 0.055, pad: 0.025 },
};

let ac = null, master = null, noiseBuf = null, timer = 0, cur = null, step = 0, bar = 0, nextT = 0, muted = false;
try { muted = localStorage.getItem('playfun-muted') === '1'; } catch (e) { /* 저장소를 못 쓰면 기본값 */ }

// ── 녹음된 BGM (assets/bgm/<곡>.wav): 4마디 루프를 끊김 없이 반복 ──
const BGM = new Set(["kitty","exercise","walking","night","stadium","menu","ninja","battle","fruittime","mission","missionquiet","rhythm","ball","freeze","run","wall","paddle","math","sort","memory","pattern","number","shadow","odd","comp","seq","catch","mole","signal","flash","star","opp","clap","tap"]);
const BGM_VOL = { rhythm: 0.45, clap: 0.45 }; // 곡별 기본 크기. 장면별로 바꾸려면 Music.play('곡@0.45')처럼 씀
const BGM_EXT = { kitty: 'ogg', exercise: 'ogg', walking: 'ogg', night: 'ogg', ninja: 'ogg' }; // 긴 곡은 ogg(용량 1/10). 나머지는 wav
const bgmLoad = {}; let bgmNode = null, bgmName = null;
function loadBgm(key) {
  if (!bgmLoad[key]) bgmLoad[key] = fetch('assets/bgm/' + key + '.' + (BGM_EXT[key] || 'wav')).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(buf => { buf.loopEndAt = loopEndOf(buf); return buf; }).catch(e => { console.warn('BGM을 못 불러왔어요', key, e); return null; });
  return bgmLoad[key];
}
// 곡 끝에 붙은 조용한 구간(최대 0.3초 정도)은 반복할 때 '툭 끊기는' 소리로 들림 → 마지막 소리 바로 뒤(+0.02초)에서 처음으로 돌아가게 함
function loopEndOf(buf) {
  const chs = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)), n = buf.length, TH = 0.006; // 약 -44dB 아래는 조용한 것으로 봄
  let i = n - 1;
  for (; i > 0; i--) if (chs.some(d => Math.abs(d[i]) >= TH)) break;
  const end = (i + 1) / buf.sampleRate + 0.02;
  return buf.duration - end > 0.03 && end > buf.duration * 0.8 ? end : buf.duration; // 거의 붙어 있으면 그대로, 이상하게 많이 비면 손대지 않음
}
function stopBgm() {
  if (bgmNode) { const n = bgmNode; bgmNode = null; try { n.g.gain.setTargetAtTime(0, ac.currentTime, 0.12); n.s.stop(ac.currentTime + 0.6); } catch (e) { /* 무시 */ } }
  bgmName = null;
}
function playBgm(key, vol) {
  const want = vol ?? BGM_VOL[key] ?? 0.9;
  if (bgmName === key) { if (bgmNode) bgmNode.g.gain.setTargetAtTime(want, ac.currentTime, 0.3); return; } // 같은 곡이면 끊지 않고 크기만 맞춤
  stopBgm(); bgmName = key; cur = null; // 합성 BGM은 끔
  loadBgm(key).then(buf => {
    if (bgmName !== key) return;                       // 그 사이 다른 곡으로 바뀜
    if (!buf) { bgmName = null; if (TRACKS[key]) Music.play(key + '#synth'); return; } // 못 불러오면 합성 BGM으로
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = buf.loopEndAt || buf.duration; g.gain.value = 0; s.connect(g); g.connect(master); s.start();
    g.gain.setTargetAtTime(want, ac.currentTime, 0.15); bgmNode = { s, g };
  });
}
function init() {
  ac = audioCtx(); if (!ac) return false;
  if (master) return true;
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}
function osc(type, f, t, dur, vol) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.03);
}
function noise(t, dur, vol, hp) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const fl = ac.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.value = hp;
  const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(fl).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.02);
}
function kick(t, v) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.22);
}
const on = (p, i) => p[i % 16] === 'x';

function stepAt(t) {
  const tr = TRACKS[cur], spb = 60 / tr.bpm / 4, b = tr.bars[bar % tr.bars.length], root = tr.key + b[0], ch = CH[b[1]];
  if (on(tr.kick, step)) kick(t, tr.kv);
  if (on(tr.snare, step)) { noise(t, 0.14, 0.2, 1200); osc('triangle', 190, t, 0.08, 0.1); }
  if (on(tr.hat, step)) noise(t, 0.04, 0.06 * tr.hv, 7500);
  if (on(tr.bass, step)) osc(tr.bassType, mf(root - 12), t, spb * tr.bassLen, tr.bassVol);
  const lead = bar % 2 ? tr.lead2 : tr.lead, li = lead[step % 16];
  if (li >= 0) osc(tr.leadType, mf(root + 12 + ch[li]), t, spb * 1.8, tr.leadVol);
  if (step % 16 === 0 && tr.pad) for (let i = 0; i < 3; i++) osc('triangle', mf(root + ch[i]), t, spb * 15, tr.pad);
}
function tick() {
  if (!cur || !ac) return;
  const spb = 60 / TRACKS[cur].bpm / 4;
  while (nextT < ac.currentTime + 0.3) { stepAt(nextT); nextT += spb; step++; if (step % 16 === 0) bar++; }
}

export const Music = {
  play(name) {
    if (!name) { this.stop(); return; }
    const [base, v] = name.split('@'); // '곡@크기'
    if (BGM.has(base)) { if (!init()) return; playBgm(base, v !== undefined ? parseFloat(v) : undefined); return; } // 녹음된 곡이 있으면 그걸로
    const synth = name.replace('#synth', '');
    if (!TRACKS[synth]) { this.stop(); return; }
    name = synth;
    if (!init()) return;                // 소리 권한 전(시작 화면 클릭 전)에는 아무 것도 안 함
    if (cur === name && !bgmName) return;
    stopBgm();
    cur = name; step = 0; bar = 0; nextT = ac.currentTime + 0.1;
    if (!timer) timer = setInterval(tick, 60);
  },
  stop() { cur = null; if (ac) stopBgm(); },
  toggle() {
    muted = !muted;
    try { localStorage.setItem('playfun-muted', muted ? '1' : '0'); } catch (e) { /* 무시 */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ac.currentTime, 0.05);
    return muted;
  },
  get muted() { return muted; },
};
