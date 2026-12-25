// 스코어보드 기록: 앱의 작은 서버(/api/scores)에 파일로 저장. 서버를 못 쓰면 브라우저 저장소(localStorage)로 대신함.
const KEY = 'playfun-scores-v1';
const LOCAL = /^(127\.|localhost)/.test(location.hostname); // 깃허브 주소에서는 서버가 없어 기록을 이 기기 브라우저에만 저장

export async function loadScores() {
  if (LOCAL) try { const r = await fetch('/api/scores'); if (r.ok) { const d = await r.json(); if (d && typeof d === 'object') return d; } } catch (e) { /* 서버 없음 */ }
  try { return JSON.parse(localStorage.getItem(KEY) || '{"seq":0}'); } catch (e) { return { seq: 0 }; }
}
async function persist(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 저장소를 못 쓰는 경우 */ }
  if (LOCAL) try { await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch (e) { /* 서버 없음 */ }
}
// 순위: 벤 과일 수가 많을수록, 같으면 점수가 높을수록, 같으면 먼저 한 사람이 위
const better = (a, b) => (b.count - a.count) || (b.score - a.score) || (a.date - b.date);

// board: 'fruit'. rec: {avatar, count, score, combo}. 돌려주는 값: {num(손님 번호), rank(내 순위), board(정렬된 전체 기록)}
export async function saveRecord(board, rec) {
  const data = await loadScores();
  data.seq = (data.seq || 0) + 1;
  const mine = { ...rec, num: data.seq, date: Date.now() };
  const list = (data[board] || []); list.push(mine); list.sort(better);
  data[board] = list.slice(0, 100);
  await persist(data);
  return { num: mine.num, rank: data[board].findIndex(r => r.num === mine.num) + 1, board: data[board] };
}
