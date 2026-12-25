// 게임마다 쓰는 인식 방식: 'body' = 전신 인식(멀리 서서 몸·손목), 'hand' = 손 인식(가까이서 손가락 모양)
// 카메라 모드에서 게임에 들어갈 때 이 값대로 자동 전환하고, 카드와 시작 화면에 표시함. 바꾸려면 여기만 고치면 됨.
export const GAME_MODE = {
  // 운동 게임 → 전신
  ninja: 'body', boss: 'body', bossquiet: 'body', fruittime: 'body', mission: 'body', missionquiet: 'body', rhythm: 'body',
  ball: 'body', freeze: 'body', freezequiet: 'body', run: 'body', wall: 'body', wallquiet: 'body', paddle: 'body', paddlequiet: 'body',
  // 수학 · 두뇌 게임 → 손
  math: 'hand', sort: 'hand', memory: 'hand', pattern: 'hand', number: 'hand', shadow: 'hand', comp: 'hand', seq: 'hand',
  // 순발력 게임 → 전신 (손목이 손 역할)
  catch: 'body', mole: 'body', signal: 'body', flash: 'body', star: 'body', opp: 'body', clap: 'body', tap: 'body',
};
export const MODE_LABEL = { body: '전신 인식', hand: '손 인식' };
export const MODE_COLOR = { body: '#2f9e44', hand: '#3a7bff' };
// 처음에 고르는 놀이 모드. quiet = 층간소음 모드(뛰거나 쿵쿵거리는 게임·동작 없음). 모드 선택 화면에서 바꿈
export const PLAY = { quiet: false };
