// 데이터만 둔다. 계산·검증은 order-core.js, 화면·서버 코드는 public/js, api/.
// 사진은 public/img/menu/<id>.png 자리. 파일이 없으면 화면이 tone 색 원으로 대신한다.

export const MENU = Object.freeze([
  { id: 'americano', name: '아메리카노', price: 4000, desc: '진하게 내린 에스프레소에 뜨거운 물을 더한 기본 커피', tone: '#5B3A29' },
  { id: 'latte', name: '카페 라테', price: 4500, desc: '에스프레소에 부드럽게 데운 우유를 가득', tone: '#B07D56' },
  { id: 'vanilla', name: '바닐라 라테', price: 5000, desc: '바닐라 시럽으로 단맛을 살짝 더한 라테', tone: '#D9B77E' },
  { id: 'coldbrew', name: '콜드브루', price: 4800, desc: '찬물로 오래 우려 쓴맛이 적은 커피', tone: '#2E1F17' },
  { id: 'matcha', name: '말차 라테', price: 5200, desc: '쌉쌀한 말차 가루와 우유를 섞은 음료', tone: '#6E8B3D' },
  { id: 'alpha-cream', name: '알파 크림 커피', price: 5500, desc: '달콤한 크림을 얹은 알파벅스 대표 메뉴', tone: '#0B5D45' },
].map(Object.freeze));

export const SIZES = Object.freeze([
  { id: 'S', label: '작은 잔', extra: 0 },
  { id: 'M', label: '보통 잔', extra: 500 },
  { id: 'L', label: '큰 잔', extra: 1000 },
].map(Object.freeze));

export const LIMITS = Object.freeze({
  nameMax: 12,       // 이름 최대 글자 수
  listMax: 30,       // 주문판에 보여 줄 최근 주문 수
  dbKeep: 500,       // DB에 남겨 둘 주문 수
  postMax: 3,        // 같은 IP가
  postWindowMs: 10_000, // 이 시간 안에 보낼 수 있는 주문 수
  cancelKeyBytes: 32,   // 주문 취소 열쇠 무작위 바이트 수
  resetFailMax: 5,      // 강사용 코드 연속 실패 허용 횟수
  resetBlockMs: 10 * 60 * 1000, // 강사용 코드 5번 틀렸을 때 막는 시간(10분)
});

// 이름을 비워 두면 카훗처럼 붙여 주는 별명 재료. "형용사 + 동물"로 12자를 넘지 않는다.
export const NICK_WORDS = Object.freeze({
  adj: Object.freeze(['용감한', '졸린', '신난', '수줍은', '배고픈', '반짝이는', '느긋한', '씩씩한', '궁금한', '행복한', '바쁜', '조용한']),
  animal: Object.freeze(['알파카', '수달', '판다', '고양이', '펭귄', '여우', '부엉이', '다람쥐', '코알라', '햄스터', '거북이', '라마']),
});
