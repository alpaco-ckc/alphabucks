// 화면 문구 데이터. 버전마다 다른 것은 저장소와 이 문구뿐이다.

export const LAYERS = Object.freeze([
  { key: 'screen', icon: 'screen', name: '화면', tech: '프론트엔드' },
  { key: 'kitchen', icon: 'server', name: '주방', tech: '백엔드' },
  { key: 'storage', icon: 'database', name: '창고', tech: 'DB' },
  { key: 'card', icon: 'card', name: '회원 카드', tech: '로그인' },
]);

export const STAGES = Object.freeze([
  {
    stage: 1,
    href: '/1-front.html',
    tab: '매장',
    title: '프론트엔드만',
    analogy: '매장만 있는 가게',
    summary: '주문받는 화면만 있어요. 주문은 이 브라우저 탭의 기억에만 적혀요.',
    lead: '주문을 받는 화면만 있어요. 주문은 지금 보고 있는 브라우저 탭의 기억에만 적혀요.',
    tries: [
      { icon: 'refresh', text: '주문한 뒤 새로고침해 보세요. 주문판이 비어 버려요.' },
      { icon: 'phone', text: '휴대폰으로 같은 주소를 열어 보세요. 내 주문이 안 보여요.' },
    ],
    note: '저장할 곳이 브라우저 메모리뿐이라 새로고침하거나 탭을 닫으면 사라지고, 다른 사람에게도 보이지 않아요.',
    boardTitle: '이 탭의 주문판',
  },
  {
    stage: 2,
    href: '/2-backend.html',
    tab: '주방',
    title: '백엔드 추가',
    analogy: '주방이 생긴 가게',
    summary: '주문이 서버로 가요. 새로고침해도 남지만 서버가 잠들면 사라질 수 있어요.',
    lead: '주문이 서버(주방)로 가요. 이제 새로고침해도 주문판이 남아 있어요.',
    tries: [
      { icon: 'refresh', text: '주문한 뒤 새로고침해 보세요. 이번에는 남아 있어요.' },
      { icon: 'moon', text: '10분쯤 쉬었다가 다시 열어 보세요. 주문이 사라져 있을 수 있어요.' },
      { icon: 'lock', text: '다른 창(시크릿 창)에서는 내 주문의 [취소]가 안 보여요.' },
    ],
    note: '주문을 서버 함수의 메모리에 적어 둬요. 서버는 한동안 요청이 없으면 잠들고, 사람이 몰리면 여러 대로 나뉘어요. 그러면 주문이 사라지거나 기기마다 다르게 보일 수 있어요. 오래 보관하려면 창고(DB)가 필요해요.',
    boardTitle: '주방에 들어온 주문',
  },
  {
    stage: 3,
    href: '/3-db.html',
    tab: '창고',
    title: 'DB 추가',
    analogy: '창고가 생긴 가게',
    summary: '주문을 데이터베이스에 적어요. 다른 기기와 다른 사람 주문도 함께 보여요.',
    lead: '주문을 데이터베이스(창고)에 적어요. 다른 기기, 다른 사람의 주문도 함께 보여요.',
    tries: [
      { icon: 'phone', text: '휴대폰으로 열어 주문해 보세요. 이 화면에도 나타나요.' },
      { icon: 'users', text: '옆 사람 주문이 보이는지 확인해 보세요.' },
      { icon: 'lock', text: '다른 창(시크릿 창)에서는 내 주문의 [취소]가 안 보여요.' },
    ],
    note: '누구나 아무 이름으로나 주문할 수 있어요. 남의 이름으로 주문해도 막을 방법이 없어요. 그래서 다음 단계에서 회원 카드(로그인)를 만들어요.',
    boardTitle: '창고에 쌓인 주문',
  },
  {
    stage: 4,
    href: '/4-login.html',
    tab: '회원',
    title: '로그인 추가',
    analogy: '회원 카드가 생긴 가게',
    summary: '로그인한 사람만 주문해요. 내 주문은 강조하고, 남의 이름은 가려요.',
    lead: '로그인한 사람만 주문할 수 있어요. 내 주문은 진하게, 다른 사람 이름은 가운데를 가려서 보여요.',
    tries: [
      { icon: 'lock', text: '로그인하지 않은 채로 주문판을 보세요. 이름이 가려져 있어요.' },
      { icon: 'card', text: 'test1로 주문한 뒤 test2로 바꿔 들어가 보세요.' },
      { icon: 'users', text: 'test2로 들어가 test1 주문을 지워 보세요. 안 지워져요.' },
    ],
    note: '로그인하면 서버가 서명한 쿠키를 브라우저에 줘요. 주문할 때마다 이 쿠키로 누구인지 확인해요. 자바스크립트로는 읽을 수 없는 쿠키라 훔쳐 가기 어려워요.',
    boardTitle: '회원 주문판',
  },
  {
    stage: 5,
    href: '/5-shop.html',
    baristaHref: '/5-barista.html',
    tab: '바리스타',
    title: '바리스타 화면 추가',
    analogy: '바리스타가 생긴 가게',
    summary: '손님과 바리스타가 같은 주문을 봐요. 바리스타가 음료를 만들면 내 주문 상태도 바뀌어요.',
    lead: '로그인 없이 주문하고 내 음료가 나오는 과정을 보세요. 바리스타 화면과 같은 창고(DB)를 함께 써요.',
    tries: [
      { icon: 'card', text: '바리스타 화면을 열고 barista / barista로 로그인하세요.' },
      { icon: 'refresh', text: '바리스타가 만들기 시작·완료를 누르면 내 주문도 5초 안에 바뀌어요.' },
    ],
    note: '바리스타만 주문 상태를 바꾸고 이름 전체를 볼 수 있어요. 손님은 주문 상태를 보고, 이 브라우저에 저장한 열쇠로 내 주문을 구분해요.',
    boardTitle: '모두의 주문판',
  },
]);

export const MEMORY_FALLBACK_NOTE =
  '지금은 DB가 연결되지 않아 서버 메모리에 임시로 저장하고 있어요. 환경 변수를 넣으면 DB에 저장돼요.';

export function stageCopy(stage) {
  return STAGES.find((s) => s.stage === stage);
}
