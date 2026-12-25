// 전체화면: 눌러서 켜고 끄는 버튼(휴대폰·태블릿·PC 공통) + F 키
const root = document.documentElement, btn = document.getElementById('fs'), tip = document.getElementById('fsTip');
const current = () => document.fullscreenElement || document.webkitFullscreenElement;
const request = root.requestFullscreen || root.webkitRequestFullscreen;
const isApp = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone; // 홈 화면 아이콘으로 연 경우
let tipTimer = 0;
function showTip(t) { tip.textContent = t; tip.hidden = false; clearTimeout(tipTimer); tipTimer = setTimeout(() => { tip.hidden = true; }, 7000); }
const isIOS = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const HELP = isIOS ? '이 기기의 브라우저는 전체화면 버튼을 지원하지 않아요. 사파리에서 공유 버튼 → "홈 화면에 추가"를 누르고, 생긴 아이콘으로 열면 주소창 없이 할 수 있어요.'
  : '여기서는 전체화면을 켤 수 없어요. 카카오톡 같은 앱 안에서 열었다면 크롬으로 다시 열어 주세요.';
export async function toggleFullscreen() {
  try {
    if (current()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (!request) { showTip(HELP); return; }
    await request.call(root, { navigationUI: 'hide' });
    tip.hidden = true;
  } catch (e) { console.warn('전체화면 실패', e); showTip(HELP); return; }
  try { await screen.orientation.lock('landscape'); } catch (e) { /* PC나 지원하지 않는 기기는 그대로 */ }
}
function paint() { btn.textContent = current() ? '전체화면 끄기' : '⛶ 전체화면'; }
btn.addEventListener('pointerdown', e => e.stopPropagation()); // 버튼 뒤의 게임이 같이 눌리지 않게
btn.addEventListener('click', () => { btn.blur(); toggleFullscreen(); });
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, paint);
paint(); btn.hidden = !!isApp && !current();
