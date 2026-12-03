// ─────────────────────────────────────────────
// 게임 이름 · 캐릭터 이름 (화면 곳곳의 글자는 여기서 바꾸면 한 번에 바뀜)
// ─────────────────────────────────────────────
export const GAME_TITLE = 'Snowtime';   // 로딩 화면·선택창 위 게임 이름, 브라우저 탭 제목
export const CHAR_NAME = '눈새';          // 캐릭터 이름 (자동 닉네임: "포근한 눈새")

// ─────────────────────────────────────────────
// 온라인 서버 주소 설정 (서버는 아직 없음 → 비워두면 혼자 하기 모드)
// 나중에 서버를 배포하면 나오는 주소(…workers.dev)를 SERVER_URL에 넣어 주세요.
// LOCAL_TEST_SERVER 를 true 로 하면 내 PC(localhost)에서 열 때 로컬 테스트 서버(8787)를 먼저 찾아봄.
// ─────────────────────────────────────────────
export const SERVER_URL = '';
export const LOCAL_TEST_SERVER = false;

// 게임 화면 버전 (서버의 MIN_CLIENT 와 맞춤). 서버가 이보다 높은 버전을 요구하면 접속이 거절되고 새로고침 안내가 뜸
export const CLIENT_VER = 1;

export function serverUrl() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (local && LOCAL_TEST_SERVER) return 'http://localhost:8787';
  return SERVER_URL.replace(/\/+$/, '');
}

// ─────────────────────────────────────────────
// 픽셀 그래픽 (3D를 낮은 해상도로 그린 뒤 픽셀이 또렷하게 크게 늘림)
// PIXEL_HEIGHT: 게임 화면 세로 픽셀 수의 기준. 작을수록 픽셀이 굵어짐 (닌텐도 DS 한 화면 = 192)
// 늘리는 배율은 항상 '기기 픽셀' 기준 정수(2배, 3배…)로 맞춤 → 윈도우 125%·150% 배율에서도 픽셀 크기가 들쭉날쭉하지 않게
//   예) 기기 픽셀 높이 800 → 2배(400줄), 1080 → 3배(360줄), 1440 → 4배(360줄)
// ─────────────────────────────────────────────
export const PIXEL_HEIGHT = 400;

// 배경음악: 개발 중 새로고침이 잦아서 잠시 꺼 둠 (파일도 안 받음, 음표 버튼도 숨김). 다시 쓰려면 true
export const BGM_ENABLED = false;
