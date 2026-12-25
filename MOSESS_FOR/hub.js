// 게임 선택 화면 (카드가 많아도 2줄로 보여 주는 공통 허브)
import { W, H, sprite, rr, text, shadowText, img, textW } from './core.js';
import { input } from './hand.js';
import { Button, updateButtons, drawButton, pickHint } from './ui.js';
import { setBodyMode } from './body.js';
import { GAME_MODE, MODE_LABEL, MODE_COLOR, PLAY } from './modes.js';

// cards: [장면id, 이름, 설명, [색1, 색2], 그림이름]
export function createGridHub(app, { title, cards, back = 'menu', bodyToggle = false }) {
  const sc = { buttons: [] };
  sc.enter = () => {
    input.range = { lo: 0.2, hi: 0.8 };
    sc.buttons = [new Button({ x: 40, y: 30, w: 220, h: 90, label: '← 메뉴', color: '#555c70', fontSize: 40, dwellTime: 0.8, onClick: () => app.go(back) })];
    if (bodyToggle) { sc.bodyBtn = new Button({ x: W / 2 - 330, y: 975, w: 660, h: 80, label: '', fontSize: 38, dwellTime: 1.2, color: '#3a7bff', onClick: () => { if (input.mode === 'camera') setBodyMode(!input.bodyMode); } }); sc.buttons.push(sc.bodyBtn); }
    const list = typeof cards === 'function' ? cards() : cards; // 모드(일반/층간소음)에 따라 달라지는 목록은 함수로 받음
    const n = list.length, perRow = n <= 5 ? n : Math.ceil(n / 2), rows = n <= 5 ? 1 : 2, cw = 330, ch = rows === 1 ? 640 : bodyToggle ? 350 : 380, gap = 30;
    list.forEach((c, i) => {
      const row = Math.floor(i / perRow), inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow, col = i - row * perRow;
      const x = (W - (inRow * cw + (inRow - 1) * gap)) / 2 + col * (cw + gap), y = rows === 1 ? 280 : (bodyToggle ? 225 : 250) + row * (ch + 30);
      sc.buttons.push(new Button({
        x, y, w: cw, h: ch, label: c[1], dwellTime: 1.2, onClick: () => app.go(c[0]),
        draw(g, b) {
          g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 30; g.shadowOffsetY = 14;
          const gr = g.createLinearGradient(0, b.y, 0, b.y + b.h); gr.addColorStop(0, c[3][0]); gr.addColorStop(1, c[3][1]);
          rr(g, b.x, b.y, b.w, b.h, 50); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
          rr(g, b.x + 10, b.y + 10, b.w - 20, b.h * 0.5, 40); g.fillStyle = 'rgba(255,255,255,.13)'; g.fill();
          const big = rows === 1, ih = big ? 280 : 190, iy = b.y + (big ? 225 : 120), im = img(c[4]);
          if (im) { const ww = im.naturalWidth * ih / im.naturalHeight, k = Math.min(1, (b.w - 60) / ww); g.drawImage(im, b.x + b.w / 2 - ww * k / 2, iy - ih * k / 2, ww * k, ih * k); }
          const md = GAME_MODE[c[0]]; if (md) { rr(g, b.x + 14, b.y + 14, 128, 36, 18); g.fillStyle = MODE_COLOR[md]; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); text(g, MODE_LABEL[md], b.x + 78, b.y + 40, 22, '#fff', 'center', 900); } // 손 인식 / 전신 인식 표시
          { let fs = big ? 46 : 40; while (fs > 24 && textW(g, c[1], fs) > b.w - 44) fs -= 2; shadowText(g, c[1], b.x + b.w / 2, b.y + (big ? 470 : 275), fs, '#fff'); } // 이름이 길면 카드 안에 들어가게 글자 크기를 줄임 text(g, c[2], b.x + b.w / 2, b.y + (big ? 545 : 330), big ? 30 : 27, 'rgba(255,255,255,.88)', 'center', 700);
        },
      }));
    });
  };
  sc.update = (dt) => {
    if (sc.bodyBtn) { const cam = input.mode === 'camera'; sc.bodyBtn.enabled = cam; sc.bodyBtn.label = !cam ? '전신 모드 (카메라 모드에서만)' : input.bodyMode ? '전신 모드: 켜짐 (누르면 끔)' : '전신 모드: 꺼짐 (멀리 서서 하려면 켜요)'; sc.bodyBtn.color = input.bodyMode ? '#2f9e44' : cam ? '#3a7bff' : '#555c70'; }
    updateButtons(sc.buttons, dt);
  };
  sc.draw = (g) => { shadowText(g, title, W / 2, 130, 96, '#fff'); drawPlayMode(g); text(g, '하고 싶은 게임을 골라요 · ' + pickHint(), W / 2, 205, 40, '#cfe3ff', 'center'); sc.buttons.forEach(b => drawButton(g, b)); };
  return sc;
}

// 지금 놀이 모드 표시 (오른쪽 위)
export function drawPlayMode(g) {
  const q = PLAY.quiet, label = q ? '🤫 층간소음 모드' : '🏃 일반 모드', w = 300;
  rr(g, W - w - 40, 40, w, 64, 32); g.fillStyle = q ? '#7d6bd6' : '#2f9e44'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
  text(g, label, W - 40 - w / 2, 83, 32, '#fff', 'center', 900);
}

export const BRAIN_CARDS = [
  ['math', '수학놀이', '사과로 계산해요', ['#4dabf7', '#1c63c9'], 'chr_math'],
  ['sort', '분류하기', '색·모양으로 나눠요', ['#ff7a45', '#d9480f'], 'chr_sort'],
  ['memory', '짝 맞추기', '같은 그림을 찾아요', ['#9b6bd6', '#5a2fa8'], 'chr_memory'],
  ['pattern', '패턴 이어가기', '다음에 올 것은?', ['#3ec6a8', '#168a73'], 'chr_pattern'],
  ['number', '숫자 순서 터치', '차례대로 터치해요', ['#f06595', '#b3245a'], 'chr_number'],
  ['shadow', '그림자 맞추기', '누구의 그림자일까?', ['#5c7cfa', '#364fc7'], 'chr_shadow'],
  ['comp', '수 비교 · 합 만들기', '어느 쪽이 클까?', ['#fab005', '#e67700'], 'chr_comp'],
  ['seq', '순서 기억', '반짝이는 순서대로!', ['#e64980', '#a61e4d'], 'chr_seq'],
];
export const REFLEX_CARDS = [
  ['catch', '막대 잡기', '떨어지는 막대를 꽉!', ['#ff7a45', '#d9480f'], 'chr_catch'],
  ['mole', '두더지 잡기', '올라온 친구를 톡!', ['#7bb661', '#2f7d32'], 'chr_mole'],
  ['signal', '신호등 반응', '초록불에 터치!', ['#3ec6a8', '#168a73'], 'chr_signal'],
  ['flash', '빛 터치', '번쩍하면 빨리!', ['#fcc419', '#e67700'], 'chr_flash'],
  ['star', '별 잡기', '2분 동안 쏟아지는 별!', ['#5c7cfa', '#364fc7'], 'chr_star'],
  ['opp', '반대로 터치', '화살표의 반대쪽!', ['#f06595', '#b3245a'], 'chr_opp'],
  ['clap', '박수 챌린지', '박자에 맞춰 짝!', ['#9775fa', '#5f3dc4'], 'chr_clap'],
  ['tap', '불 빨리 누르기', '켜진 불만 타타탁!', ['#fa5252', '#c92a2a'], 'chr_tap'],
];

// 운동 게임 목록: 일반 모드는 전부, 층간소음 모드는 조용한 버전만 (소 피하기는 점프·옆 이동이 핵심이라 뺌)
export const moveCards = () => PLAY.quiet ? MOVE_CARDS_QUIET : MOVE_CARDS;
export const MOVE_CARDS = [
  ['ninja', '과일 닌자', '칼로 휙휙 베요', ['#ff7a45', '#d9480f'], 'chr_ninja'],
  ['boss', '몬스터전', '몬스터 사냥', ['#9b6bd6', '#5a2fa8'], 'chr_boss'],
  ['mission', '동작 미션', '나오는 동작 따라 하기', ['#3ec6a8', '#168a73'], 'chr_mission'],
  ['rhythm', '리듬터치', '박자에 맞춰 터치', ['#f06595', '#b3245a'], 'chr_rhythm'],
  ['fruittime', '과일닌자 타임어택', '60초 순위 대결', ['#f5a623', '#c26a00'], 'chr_fruittime'],
  ['ball', '야구게임', '오른손으로 휙!', ['#4dabf7', '#1c63c9'], 'chr_ball'],
  ['freeze', '무궁화 놀이', '노래 땐 걷고 돌아보면 얼음', ['#74b816', '#3b5b0a'], 'moogoong_turn'],
  ['run', '소 피하기', '소를 피하고 울타리 점프!', ['#ff922b', '#d9480f'], 'chr_run'],
  ['wall', '벽 통과하기', '구멍 모양 자세로!', ['#845ef7', '#5f3dc4'], 'chr_wall'],
  ['paddle', '벽돌깨기', '허리로 공을 받아요', ['#22b8cf', '#0b7285'], 'chr_paddle'],
];
export const MOVE_CARDS_QUIET = [
  ['ninja', '과일 닌자', '칼로 휙휙 베요', ['#ff7a45', '#d9480f'], 'chr_ninja'],
  ['bossquiet', '몬스터전', '몬스터 사냥 (팔로 피하기)', ['#9b6bd6', '#5a2fa8'], 'chr_boss'],
  ['missionquiet', '동작 미션', '조용한 동작만', ['#3ec6a8', '#168a73'], 'chr_mission'],
  ['rhythm', '리듬터치', '박자에 맞춰 터치', ['#f06595', '#b3245a'], 'chr_rhythm'],
  ['fruittime', '과일닌자 타임어택', '60초 순위 대결', ['#f5a623', '#c26a00'], 'chr_fruittime'],
  ['ball', '야구게임', '오른손으로 휙!', ['#4dabf7', '#1c63c9'], 'chr_ball'],
  ['freezequiet', '무궁화 놀이', '팔 흔들다가 얼음!', ['#74b816', '#3b5b0a'], 'moogoong_back'],
  ['wallquiet', '벽 통과하기', '제자리 자세로!', ['#845ef7', '#5f3dc4'], 'chr_wall'],
  ['paddlequiet', '벽돌깨기', '손으로 받침 움직이기', ['#22b8cf', '#0b7285'], 'chr_paddle'],
];
