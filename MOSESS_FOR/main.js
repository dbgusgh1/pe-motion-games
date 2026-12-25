import { W, H, ctx, mascot, drawImg, img, imgProgress, sprite, textW, drawHitScreen, rr, text, shadowText, unlockAudio, updateParticles, drawParticles } from './core.js';
import { input, initCamera, updateHands, enableMouseMode, useCamera, stats, camErrorMessage, setDelegate, cam } from './hand.js';
import { pose, updatePose, drawSkeleton } from './pose.js';
import { setBodyMode, updateBody } from './body.js';
import { Music } from './music.js';
import { Button, updateButtons, drawButton, updatePair, pickHint } from './ui.js';
import { createMathScene } from './math.js';
import { createSortScene, createMemoryScene, createPatternScene, createNumberScene } from './brain.js';
import { createCatchScene, createMoleScene, createSignalScene } from './reflex.js';
import { createFlashScene, createStarScene, createOppositeScene, createClapScene, createTapScene } from './reflex2.js';
import { createShadowScene, createCompareScene, createSeqScene } from './brain2.js';
import { createTestScene } from './testscene.js';
import { GAME_MODE, MODE_LABEL, MODE_COLOR, PLAY } from './modes.js';
import { createGridHub, BRAIN_CARDS, REFLEX_CARDS, moveCards, drawPlayMode } from './hub.js';
import { createBallScene, createFreezeScene, createRunScene, createWallScene, createPaddleScene } from './body2.js';
import { createFruitTimeScene, createNinjaScene, createBattleScene, createMissionScene, createModeMenu, createRhythmScene } from './workout.js';

const video = document.getElementById('v');
const MUSIC = { // 장면 → 곡 이름 (assets/bgm/<곡>.wav|ogg). null = 음악 없음. '곡@0.45' = 그 장면에서만 작게
  // 기본 곡(My Kitty): 메뉴·선택 화면과 수학·두뇌 게임
  test: 'kitty', modesel: 'kitty', menu: 'kitty', move: 'kitty', brainhub: 'kitty', reflex: 'kitty',
  math: 'kitty', sort: 'kitty', memory: 'kitty', pattern: 'kitty', number: 'kitty', shadow: 'kitty', comp: 'kitty', seq: 'kitty',
  // 운동 게임: 지정한 곡(과일 닌자·몬스터전·야구게임 함성·무궁화는 음악 없음) 말고는 모두 '달리기'
  ninja: 'ninja', boss: 'battle', bossquiet: 'battle', ball: 'stadium', freeze: null, freezequiet: null,
  fruittime: 'exercise', mission: 'exercise', missionquiet: 'exercise', rhythm: 'exercise@0.45', run: 'exercise', wall: 'exercise', wallquiet: 'exercise', paddle: 'exercise', paddlequiet: 'exercise',
  // 순발력 게임: 별 잡기는 깊은 밤 시골 소리, 나머지는 'Walking' (박수 챌린지는 자기 박자가 있어 작게)
  star: 'night', catch: 'walking', mole: 'walking', signal: 'walking', flash: 'walking', opp: 'walking', clap: 'walking@0.45', tap: 'walking',
};
let modeNote = null; // 인식 방식이 자동으로 바뀌었을 때 잠깐 보여 주는 안내
const app = { go(name) {
  scene.leave && scene.leave();
  const need = GAME_MODE[name]; // 이 게임이 쓰는 인식 방식 (손 / 전신)
  if (need && input.mode === 'camera' && !!input.bodyMode !== (need === 'body')) { setBodyMode(need === 'body'); modeNote = { t: 3.2, text: need === 'body' ? '전신 인식 모드로 들어갑니다' : '손 인식 모드로 들어갑니다', sub: need === 'body' ? '카메라에서 두세 걸음 떨어져 서 주세요' : '카메라 가까이에서 손을 보여 주세요', color: MODE_COLOR[need] }; }
  scene = scenes[name]; scene.enter && scene.enter(); if (name in MUSIC) Music.play(MUSIC[name]); } };

// ───── 시작 화면 ─────
const start = {
  buttons: [], err: '', loading: false,
  enter() {
    input.range = { lo: 0.2, hi: 0.8 };
    this.buttons = [
      new Button({ x: W / 2 - 360, y: 750, w: 720, h: 140, label: '시작하기', color: '#f76707', fontSize: 72, dwellTime: 99, onClick: () => this.begin(true, true) }),
      new Button({ x: W / 2 - 360, y: 908, w: 720, h: 100, label: '마우스로 체험', color: '#555c70', fontSize: 48, dwellTime: 99, onClick: () => this.begin(false) }),
      new Button({ x: 110, y: 920, w: 430, h: 90, label: '몸 · 손 인식 테스트', color: '#3a7bff', fontSize: 38, dwellTime: 99, onClick: () => this.begin(true, true, 'test') }),
    ];
  },
  async begin(cam, body, target = 'modesel') { // 시작하면 먼저 일반 / 층간소음 모드를 고름
    unlockAudio(); this.err = '';
    if (!cam) { enableMouseMode(); app.go(target); return; }
    try { this.loading = true; await initCamera(video); this.loading = false; if (body) setBodyMode(true); app.go(target); }
    catch (e) { console.error(e); this.loading = false; this.err = camErrorMessage(e) + ' (마우스로 체험은 카메라 없이 할 수 있어요)'; }
  },
  update(dt) {
    if (this.loading) return;
    // 마우스 클릭으로만 시작 (소리/카메라 권한을 위해 사용자 제스처 필요)
    for (const b of this.buttons) {
      if (input.mode === 'none' && mouseClick && b.contains(mouseClick.x, mouseClick.y)) { mouseClick = null; b.onClick(); return; }
    }
    mouseClick = null;
  },
  draw(g) {
    // 로고(PLAY FUN!)는 배경 그림에 있으므로 따로 쓰지 않고, 글자와 버튼은 모두 아래 잔디밭에 둠
    shadowText(g, '카메라에서 두세 걸음 떨어져 서 주세요', W / 2, 690, 40, '#fffbd0', 'center', 700);
    if (this.loading) shadowText(g, input.status, W / 2, 850, 54, '#ffe066');
    else this.buttons.forEach(b => drawButton(g, b));
    mascot(g, 'chr_base', 1640, 1070, 360, performance.now() / 1000);
    if (this.err) { // 긴 오류 문구는 두 줄로 나눠 빨간 판 위에 표시
      const words = this.err.split(' '), lines = ['']; for (const w of words) { if ((lines[lines.length - 1] + ' ' + w).length > 58) lines.push(w); else lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + w; }
      g.save(); rr(g, 220, 1012 - (lines.length - 1) * 38, W - 440, 28 + lines.length * 40, 22); g.fillStyle = 'rgba(120,10,20,.82)'; g.fill(); g.restore();
      lines.forEach((l, i) => text(g, l, W / 2, 1042 - (lines.length - 1) * 38 + i * 40, 32, '#fff', 'center', 800));
    }
    shadowText(g, 'Enter 키를 누르거나 버튼을 눌러 시작해요 · M 마우스 체험 · T 인식 테스트', W / 2, 1062, 26, '#ffffffcc', 'center', 700);
  },
};
let mouseClick = null;
document.addEventListener('pointerdown', e => {
  const r = ctx.canvas.getBoundingClientRect();
  mouseClick = { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
});

// ───── 메인 메뉴 ─────
const menu = {
  buttons: [],
  enter() {
    input.range = { lo: 0.2, hi: 0.8 };
    const cards = [
      ['🏃', '운동 게임', '닌자·몬스터전·미션·리듬', ['#ff7a45', '#d9480f'], 'move', 'chr_cat_move'],
      ['🍎', '수학·두뇌 게임', '수학 · 분류 · 기억 · 패턴', ['#4dabf7', '#1c63c9'], 'brainhub', 'chr_cat_brain'],
      ['⚡', '순발력 게임', '막대 · 두더지 · 신호등', ['#b57bff', '#6d2fd1'], 'reflex', 'chr_cat_reflex'],
    ];
    this.modeBtn = new Button({ x: 40, y: 30, w: 300, h: 90, label: '← 모드 선택', color: '#555c70', fontSize: 38, dwellTime: 0.8, onClick: () => app.go('modesel') });
    this.buttons = cards.map((c, i) => new Button({
      x: 110 + i * 600, y: 300, w: 540, h: 620, label: c[1], dwellTime: 1.2, enabled: !c[6], onClick: () => { if (!c[6]) app.go(c[4]); },
      draw(g, b) {
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 40; g.shadowOffsetY = 18;
        const gr = g.createLinearGradient(0, b.y, 0, b.y + b.h); gr.addColorStop(0, c[3][0]); gr.addColorStop(1, c[3][1]);
        rr(g, b.x, b.y, b.w, b.h, 60); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
        rr(g, b.x + 12, b.y + 12, b.w - 24, b.h / 2, 50); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill();
        if (!drawImg(g, c[5], b.x + b.w / 2, b.y + 215, 330)) text(g, c[0], b.x + b.w / 2, b.y + 220, 230, '#fff', 'center');
        shadowText(g, c[1], b.x + b.w / 2, b.y + 495, 68, '#fff');
        if (c[6]) { // 개발 중: 어둡게 덮고 배지 표시
          rr(g, b.x, b.y, b.w, b.h, 60); g.fillStyle = 'rgba(15,15,35,.62)'; g.fill();
          g.save(); g.translate(b.x + b.w / 2, b.y + 250); g.rotate(-0.12);
          rr(g, -210, -60, 420, 120, 28); g.fillStyle = '#ffd43b'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#7a5a00'; g.stroke();
          text(g, '개발 중', 0, 4, 74, '#3d2c00', 'center', 900); g.restore();
          text(g, '조금만 기다려 주세요', b.x + b.w / 2, b.y + 560, 34, 'rgba(255,255,255,.9)', 'center', 700);
        }
      },
    }));
    this.buttons.push(this.modeBtn);
  },
  update(dt) { updateButtons(this.buttons, dt); },
  draw(g) {
    shadowText(g, 'MOSESS_FOR', W / 2 + 60, 130, 110, '#fff'); drawPlayMode(g);
    sprite(g, 'chr_base', W / 2 + 60 - textW(g, 'MOSESS_FOR', 110) / 2 - 100, 132, 150);
    text(g, pickHint(), W / 2, 225, 42, '#cfe3ff', 'center');
    this.buttons.forEach(b => drawButton(g, b));
    const n = input.hands.length;
    text(g, `음악 ${Music.muted ? '꺼짐' : '켜짐'}`, W - 40, 995, 28, 'rgba(255,255,255,.8)', 'right', 700);
    text(g, '키보드  M 마우스 · C 손 인식 · B 전신 · N 음악 · F 전체화면', 40, 1045, 26, 'rgba(255,255,255,.75)', 'left', 700);
    if (input.bodyMode) text(g, '전신 모드 · ' + (!pose.ready ? '전신 인식 준비 중...' : input.body && input.body.ok ? '전신이 보여요! 손목이 손 역할을 해요' : '뒤로 물러나 온몸이 보이게 서 주세요'), W / 2, 1010, 38, input.body && input.body.ok ? '#8ce99a' : '#ffe066', 'center');
    else text(g, input.mode === 'camera' ? (n ? `손 ${n}개 인식됨 ✔` : '손을 카메라에 보여 주세요') : '마우스 모드', W / 2, 1010, 40, n || input.mode === 'mouse' ? '#8ce99a' : '#ffe066', 'center');
  },
};

const scenes = {
  start, menu,
  modesel: createModeMenu(app, '어떻게 놀까요?', [
    [() => { PLAY.quiet = false; app.go('menu'); }, '일반 모드', '모든 게임을 해요', '점프 · 달리기 · 제자리 걸음 …', ['#2f9e44', '#1b6b2c'], 'chr_cat_move'],
    [() => { PLAY.quiet = true; app.go('menu'); }, '층간소음 모드', '조용한 게임만 해요', '뛰지 않아요 · 팔과 상체로만 움직여요', ['#7d6bd6', '#4a3aa8'], 'mon_ghost_idle'],
  ], null, '아래층에 소리가 울리지 않게 하려면 층간소음 모드'),
  math: createMathScene(app), test: createTestScene(app), brainhub: createGridHub(app, { title: '수학 · 두뇌 게임', cards: BRAIN_CARDS }), shadow: createShadowScene(app), comp: createCompareScene(app), seq: createSeqScene(app), sort: createSortScene(app), memory: createMemoryScene(app), pattern: createPatternScene(app), number: createNumberScene(app), reflex: createGridHub(app, { title: '순발력 게임', cards: REFLEX_CARDS }), flash: createFlashScene(app), star: createStarScene(app), opp: createOppositeScene(app), clap: createClapScene(app), tap: createTapScene(app), catch: createCatchScene(app), mole: createMoleScene(app), signal: createSignalScene(app),
  move: createGridHub(app, { title: '운동 게임', cards: moveCards, bodyToggle: true }), ball: createBallScene(app), freeze: createFreezeScene(app), freezequiet: createFreezeScene(app, true), run: createRunScene(app), wall: createWallScene(app), wallquiet: createWallScene(app, true), paddle: createPaddleScene(app), paddlequiet: createPaddleScene(app, true),
  ninja: createNinjaScene(app), fruittime: createFruitTimeScene(app), boss: createBattleScene(app), bossquiet: createBattleScene(app, true), mission: createMissionScene(app, false), missionquiet: createMissionScene(app, true), rhythm: createRhythmScene(app),
};
let scene = start; start.enter();
// 장면별 배경 이미지와 어둡게 깔 정도(글자·도형이 잘 보이도록)
const BG = { start: ['bg_main', 0], menu: ['bg_village', 0.28], modesel: ['bg_village', 0.32], bossquiet: ['bg_dungeon', 0.06], wallquiet: ['bg_circus', 0.1], paddlequiet: ['bg_island', 0.05], math: ['bg_mathvillage', 0.16], brainhub: ['bg_space', 0.2], shadow: ['bg_night', 0.12], comp: ['bg_board', 0], seq: ['bg_board', 0], flash: ['bg_nightsky', 0], star: ['bg_nightsky', 0], opp: ['bg_sky', 0.4], clap: ['bg_stadium', 0.04], tap: ['bg_space', 0.12], sort: ['bg_board', 0], memory: ['bg_board', 0], pattern: ['bg_board', 0], number: ['bg_board', 0], reflex: ['bg_sky', 0.38], catch: ['bg_gym', 0.16], mole: ['bg_mole', 0.16], signal: ['bg_road', 0.2],
  move: ['bg_playground', 0.32], ball: ['bg_baseball', 0.06], freezequiet: ['bg_moogoong', 0.08], freeze: ['bg_moogoong', 0.08], run: ['bg_pasture', 0.04], wall: ['bg_circus', 0.1], paddle: ['bg_island', 0.05], ninja: ['bg_sky', 0.3], fruittime: ['bg_sky', 0.3], boss: ['bg_dungeon', 0.06], mission: ['bg_playground', 0.4], missionquiet: ['bg_playground', 0.4], rhythm: ['bg_village', 0.5] };
const sceneName = () => Object.keys(scenes).find(k => scenes[k] === scene);

// ───── 배경 ─────
const stars = Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 3 + 1, s: Math.random() * 20 + 5 }));
function drawBg(g, t) {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#16215e'); gr.addColorStop(1, '#3b1c6b');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const [bgName, dim] = BG[sceneName()] || [];
  const bgFile = scene.bgName || bgName; // 장면이 배경을 직접 고를 수 있음 (보스 스테이지)
  const bg = bgFile && img(bgFile);
  if (bg) {
    g.imageSmoothingQuality = 'high';
    const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight); // 화면을 꽉 채우도록(cover)
    g.save(); g.globalAlpha = scene.bgAlpha ?? 1; // 시작 화면에서는 배경을 옅게
    g.drawImage(bg, (W - bg.naturalWidth * s) / 2, (H - bg.naturalHeight * s) / 2, bg.naturalWidth * s, bg.naturalHeight * s);
    g.fillStyle = 'rgba(10,15,50,' + dim + ')'; g.fillRect(0, 0, W, H); g.restore();
  }
  if (input.mode === 'camera' && input.video && input.video.readyState >= 2 && scene !== start) {
    // 반투명 거울 영상: 내 모습이 배경에 비쳐요
    g.save(); g.globalAlpha = scene.videoAlpha ?? (input.bodyMode ? 0.4 : bg ? 0.12 : 0.28); g.translate(W, 0); g.scale(-1, 1); g.drawImage(input.video, 0, 0, W, H); g.restore();
  }
  if (bg) return; // 배경 그림이 있으면 별 장식은 생략
  g.fillStyle = 'rgba(255,255,255,.35)';
  for (const s of stars) { g.beginPath(); g.arc(s.x, (s.y + t * s.s) % H, s.r, 0, 7); g.fill(); }
}

// 전신 모드: 내 뼈대(옅게)와 화면 아래 '나'의 위치 표시
function drawBodyOverlay(g) {
  if (!input.bodyMode) return;
  if (scene !== scenes.mission) { g.save(); g.globalAlpha = 0.35; drawSkeleton(g); g.restore(); }
  const b = input.body; if (!b || !b.ok) return;
  g.save(); g.globalAlpha = 0.9; g.fillStyle = 'rgba(255,214,64,.35)'; g.beginPath(); g.arc(b.x, H - 60, 50, 0, 7); g.fill();
  g.strokeStyle = '#ffd43b'; g.lineWidth = 6; g.stroke(); text(g, '나', b.x, H - 58, 44, '#fff', 'center'); g.restore();
}
// 모든 화면 오른쪽 아래에 항상: F 키로 전체화면 (작고 반투명). 전체화면일 때는 '끄기'로 바뀜
function drawFullscreenHint(g) {
  const label = document.fullscreenElement ? 'F  전체화면 끄기' : 'F  전체화면', w = textW(g, label, 22, 700) + 34;
  g.save(); rr(g, W - w - 20, H - 48, w, 34, 17); g.fillStyle = 'rgba(0,0,0,.28)'; g.fill();
  text(g, label, W - 20 - w / 2, H - 31, 22, 'rgba(255,255,255,.72)', 'center', 700); g.restore();
}
// 터치형 게임(별 잡기·두더지·빛 터치 등)의 손 표시: 닌자의 '기본 오라'처럼 흰 빛 덩어리 + 지나간 길에 남는 잔상
const CUR_TRAIL = new Map();
function drawAuraCursors(g) {
  const t = performance.now() / 1000, c = '235,240,255', R = 62;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  for (const h of input.hands) {
    let tr = CUR_TRAIL.get(h.id); if (!tr) { tr = []; CUR_TRAIL.set(h.id, tr); }
    tr.push({ x: h.x, y: h.y, t }); while (tr.length && t - tr[0].t > 0.6) tr.shift();
    for (let i = 1; i < tr.length; i++) { // 빛 띠
      const a = tr[i - 1], b = tr[i], k = Math.max(0, 1 - (t - b.t) / 0.6); if (Math.hypot(b.x - a.x, b.y - a.y) > 600) continue;
      g.strokeStyle = `rgba(${c},${k * 0.55})`; g.lineWidth = 26 * k; g.shadowColor = 'rgba(235,240,255,.9)'; g.shadowBlur = 24; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.shadowBlur = 0; g.strokeStyle = `rgba(255,255,255,${k * 0.85})`; g.lineWidth = 7 * k; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    for (const age of [0.1, 0.2, 0.3, 0.4]) { // 흐려지는 오라 그림자(잔상)
      let p = tr[0]; for (let i = tr.length - 1; i >= 0; i--) if (tr[i].t <= t - age) { p = tr[i]; break; }
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, R * 0.8), k = 1 - age / 0.5; gr.addColorStop(0, `rgba(${c},${0.35 * k})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, R * 0.8, 0, 7); g.fill();
    }
    const r = R * (1 + 0.09 * Math.sin(t * 8 + h.x * 0.01)), gr = g.createRadialGradient(h.x, h.y, 0, h.x, h.y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.2, `rgba(${c},.8)`); gr.addColorStop(0.55, `rgba(${c},.32)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(h.x, h.y, r, 0, 7); g.fill();
  }
  for (const id of [...CUR_TRAIL.keys()]) if (!input.hands.some(h => h.id === id)) CUR_TRAIL.delete(id);
  g.restore();
}
function drawCursors(g) {
  if (input.pair) { // 두 손 모음: 이 점이 버튼을 누르는 위치
    const p = input.pair; g.save(); g.translate(p.x, p.y);
    g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fillStyle = 'rgba(255,214,64,.28)'; g.fill();
    g.lineWidth = 9; g.strokeStyle = '#ffd43b'; g.stroke(); g.restore();
  }
  if (scene.auraCursor && !scene.hideCursor) { drawAuraCursors(g); return; } // 터치형 게임: 손 그림 대신 오라 (두 손 모으기 표시는 위에서 이미 그림)
  if (!scene.hideCursor) for (const h of input.hands) {
    // 사용자가 지금 하고 있는 손 모양(편 손·주먹·집기·브이)과 왼손/오른손을 그대로 보여 줌
    const side = (h.id === 'bL' || h.label === 'Left') ? 'L' : 'R';
    let shape = h.shape || (h.fist ? 'fist' : h.pinching ? 'pinch' : 'open');
    if (input.mode === 'mouse' && h.grab) shape = 'fist'; // 마우스를 누르면 주먹
    const im = img('hand_' + shape + '_' + side);
    g.save(); g.translate(h.x, h.y);
    if (im) {
      const hh = (shape === 'open' || shape === 'peace') ? 170 : 140, w0 = im.naturalWidth * hh / im.naturalHeight;
      g.beginPath(); g.arc(0, 0, 66, 0, 7); g.fillStyle = h.grab ? 'rgba(255,138,77,.30)' : 'rgba(255,255,255,.16)'; g.fill(); // 손 뒤의 은은한 원: 배경과 구분
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
      g.drawImage(im, -w0 / 2, -hh / 2, w0, hh);
    } else { // 그림을 못 불러왔을 때의 예전 모양
      g.beginPath(); g.arc(0, 0, 30, 0, 7); g.lineWidth = 7; g.strokeStyle = h.fist ? '#ff8a4d' : '#fff'; g.stroke();
    }
    g.restore();
  }
}

// ───── 키보드: F 전체화면 / Esc 메뉴 / M 마우스 모드 ─────
window.addEventListener('keydown', e => {
  if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  if (e.key === 'Escape' && scene !== menu && scene !== start) app.go('menu');
  const onStart = scene === start; // 시작 화면에서는 버튼으로 고름
  if (onStart && !start.loading) { // 마우스 없이도 시작할 수 있게: Enter/Space = 시작하기, M = 마우스 체험
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start.begin(true, true); }
    else if (e.key === 't' || e.key === 'T') start.begin(true, true, 'test'); // 인식 테스트
    else if (e.key === 'm' || e.key === 'M') start.begin(false);
  }
  const camErr = (err) => console.error('카메라를 켤 수 없어요', err);
  if (!onStart && (e.key === 'm' || e.key === 'M')) { setBodyMode(false); enableMouseMode(); }                                    // 마우스 모드
  if (!onStart && (e.key === 'c' || e.key === 'C')) useCamera(video).then(() => setBodyMode(false)).catch(camErr);                 // 카메라(손 인식) 모드
  if (!onStart && (e.key === 'b' || e.key === 'B')) { if (input.bodyMode) setBodyMode(false); else useCamera(video).then(() => setBodyMode(true)).catch(camErr); } // 전신 모드
  if (e.key === 'n' || e.key === 'N') Music.toggle();
  if ((e.key === 'g' || e.key === 'G') && input.mode === 'camera') setDelegate(cam.delegate === 'GPU' ? 'CPU' : 'GPU'); // 인식이 이상하면 GPU ↔ CPU 전환
});

// 게임 시작 화면에 '손 인식 게임 / 전신 인식 게임' 표시 + 방식이 바뀐 직후 큰 안내
function drawModeBadge(g, dt) {
  const need = GAME_MODE[sceneName()];
  if (need && scene.phase === 'ready' && input.mode === 'camera') {
    const label = MODE_LABEL[need] + ' 게임', w = 330;
    rr(g, W / 2 - w / 2, 28, w, 64, 32); g.fillStyle = MODE_COLOR[need]; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
    text(g, label, W / 2, 72, 36, '#fff', 'center', 900);
  }
  if (modeNote && modeNote.t > 0) {
    modeNote.t -= dt; g.save(); g.globalAlpha = Math.min(1, modeNote.t / 0.6);
    rr(g, W / 2 - 700, 360, 1400, 300, 50); g.fillStyle = 'rgba(8,12,40,.9)'; g.fill(); g.lineWidth = 8; g.strokeStyle = modeNote.color; g.stroke();
    shadowText(g, modeNote.text, W / 2, 490, 84, '#fff'); text(g, modeNote.sub, W / 2, 590, 42, '#cfe3ff', 'center'); g.restore();
  }
}

// ───── 뒤로 가기 동작 ─────
// 화면 구석의 '← 메뉴' 버튼은 멀어서 누르기 힘드니, 두 손을 머리 위(화면 위쪽)에서 모으고 1.5초 있으면 뒤로(메뉴) 감
const BACK = { t: 0, cool: 0 }, BACK_HOLD = 3, BACK_Y = 0.22;
function backButtonOf(sc) { const b = (sc.buttons || []).filter(x => x && x.label != null); return b.find(x => /^←/.test(String(x.label))) || b.find(x => /메뉴로|모드 선택|게임 선택/.test(String(x.label))); }
function updateBackGesture(dt) {
  BACK.cool = Math.max(0, BACK.cool - dt);
  const p = input.mode === 'camera' ? input.pair : null, usable = scene !== start && scene !== menu && !!backButtonOf(scene);
  const on = !!p && usable && p.y < H * BACK_Y && BACK.cool <= 0;
  BACK.t = on ? BACK.t + dt : Math.max(0, BACK.t - dt * 2);
  if (BACK.t >= BACK_HOLD) { BACK.t = 0; BACK.cool = 2; const b = backButtonOf(scene); if (b && b.onClick) b.onClick(); }
}
function drawBackGesture(g) {
  if (input.mode !== 'camera' || scene === start || scene === menu || !backButtonOf(scene)) return;
  if (BACK.t > 0.12) { // 하고 있는 중: 가운데 위에 게이지
    const k = Math.min(1, BACK.t / BACK_HOLD), cx = W / 2, cy = 270;
    g.save(); g.fillStyle = 'rgba(8,12,40,.7)'; g.beginPath(); g.arc(cx, cy, 92, 0, 7); g.fill();
    g.lineWidth = 14; g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.stroke();
    g.strokeStyle = '#ffd43b'; g.beginPath(); g.arc(cx, cy, 70, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke(); g.restore();
    shadowText(g, '뒤로', cx, cy + 14, 44, '#fff');
  } else text(g, '두 손을 머리 위에서 3초 모으면 뒤로', 40, 158, 24, 'rgba(255,255,255,.7)', 'left', 700);
}

// ───── 로딩 화면 ─────
// 시작 화면 그림과 미리 요청한 그림을 다 불러오면 로딩 화면을 서서히 없앰 (오래 걸려도 25초 뒤에는 그냥 시작)
const LOAD = { el: document.getElementById('loading'), msg: document.getElementById('loadMsg'), bar: document.getElementById('loadBar'), t0: performance.now(), done: false };
for (const n of Object.values(BG)) img(n[0]); // 배경 그림도 미리 불러 둠
function updateLoading(now) {
  if (LOAD.done || !LOAD.el) return;
  const p = imgProgress(), k = p.total ? p.done / p.total : 0, ready = img('bg_main') && img('chr_base') && p.done >= p.total;
  LOAD.bar.style.width = Math.round(k * 100) + '%'; LOAD.msg.textContent = '게임을 불러오는 중이에요... ' + Math.round(k * 100) + '%';
  if ((ready && now - LOAD.t0 > 600) || now - LOAD.t0 > 25000) { LOAD.done = true; LOAD.el.classList.add('hide'); setTimeout(() => LOAD.el.remove(), 600); }
}

// ───── 메인 루프 ─────
// ───── 끊김(멈칫) 기록 ─────
// 한 프레임이 0.18초 넘게 걸리면 '스톨'로 기록하고 원인을 나눠 적음: 인식(카메라 분석) / 게임 계산 / 그리기 / 프로그램 밖(그래픽·메모리 정리·PC 부하)
// F9: 화면에 fps와 최근 스톨 표시.  기록은 perf.log에도 저장됨 (앱: %APPDATA%\PlayFun\perf.log)
const PERF = { show: false, t0: performance.now(), stalls: [], pending: [], fpsN: 0, fpsT: 0, fps: 0, worst: 0, worstT: 0 };
window.addEventListener('keydown', e => { if (e.key === 'F9') PERF.show = !PERF.show; });
function perfRecord(now, gap, det, upd, drw) {
  PERF.fpsN++; if (now - PERF.fpsT >= 1000) { PERF.fps = Math.round(PERF.fpsN * 1000 / (now - PERF.fpsT)); PERF.fpsN = 0; PERF.fpsT = now; }
  if (gap > PERF.worst || now - PERF.worstT > 5000) { PERF.worst = gap; PERF.worstT = now; }
  if (gap < 180 || gap > 15000) return; // 너무 긴 것(탭이 숨겨졌다 돌아온 경우 등)은 제외
  const inside = det + upd + drw, cause = det > gap * 0.5 ? '인식(카메라 분석)' : upd > gap * 0.5 ? '게임 계산' : drw > gap * 0.5 ? '그리기' : inside < gap * 0.4 ? '프로그램 밖(그래픽·메모리 정리·PC)' : '여러 곳';
  const s = { at: +((now - PERF.t0) / 1000).toFixed(1), gap: Math.round(gap), det: Math.round(det), upd: Math.round(upd), drw: Math.round(drw), cause, scene: sceneName() };
  PERF.stalls.push(s); if (PERF.stalls.length > 40) PERF.stalls.shift();
  PERF.pending.push(`${new Date().toISOString()} ${s.scene} +${s.at}s 멈춤 ${s.gap}ms (인식 ${s.det} / 계산 ${s.upd} / 그리기 ${s.drw}) → ${s.cause} · 카메라 ${Math.round(stats.camFps)}fps 인식 ${Math.round(stats.detFps)}회/초 ${Math.round(stats.ms)}ms`);
}
setInterval(() => { if (!PERF.pending.length || !/^(127\.|localhost)/.test(location.hostname)) { PERF.pending.length = 0; return; } const body = PERF.pending.splice(0).join('\n'); fetch('/api/perf', { method: 'POST', body }).catch(() => {}); }, 5000);
function drawPerf(g) {
  if (!PERF.show) return; const lines = ['F9 · 화면 ' + PERF.fps + 'fps · 최근 5초 가장 긴 프레임 ' + Math.round(PERF.worst) + 'ms · 카메라 ' + Math.round(stats.camFps) + 'fps · 인식 ' + Math.round(stats.ms) + 'ms', ...PERF.stalls.slice(-6).map(s => '+' + s.at + 's 멈춤 ' + s.gap + 'ms → ' + s.cause + ' (인식' + s.det + ' 계산' + s.upd + ' 그리기' + s.drw + ')')];
  g.save(); rr(g, 20, 150, 1180, 44 + lines.length * 34, 18); g.fillStyle = 'rgba(0,0,0,.72)'; g.fill(); lines.forEach((l, i) => text(g, l, 40, 185 + i * 34, 26, i === 0 ? '#8ce99a' : '#ffd8a8', 'left', 700)); g.restore();
}
let last = performance.now();
function frame(now) {
  const raw = now - last, dt = Math.min(0.05, raw / 1000); last = now;
  updateLoading(now);
  let p0 = performance.now(), p1 = p0, p2 = p0, p3 = p0;
  try {
    updateHands(now); updatePose(now); updateBody(now); p1 = performance.now(); updatePair(); updateBackGesture(dt);
    document.body.style.cursor = scene === start ? 'default' : 'none'; // 시작 화면에서만 마우스 커서 표시
    scene.update(dt); updateParticles(dt); p2 = performance.now();
    const t = now / 1000;
    drawBg(ctx, t); scene.draw(ctx, t); drawParticles(ctx); drawBodyOverlay(ctx); drawFullscreenHint(ctx); drawBackGesture(ctx); drawModeBadge(ctx, dt); drawCursors(ctx); drawHitScreen(ctx, dt); drawPerf(ctx); p3 = performance.now();
  } catch (e) { console.error(e); }
  perfRecord(now, raw, p1 - p0, p2 - p1, p3 - p2);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__app = { app, scenes, input, pose }; // 디버깅용
