# 알파벅스(AlphaBucks)

커피 주문 앱을 다섯 단계로 확장하면서 **프론트엔드 · 백엔드 · DB · 로그인 · 역할별 화면**이 각각 무엇을 바꾸는지 직접 눌러 보는 교육용 예제입니다. AI 교육 7회차(바이브코딩) 2차시 실습용으로 만들었습니다.

> 알파벅스는 스타벅스와 관계없는 교육용 패러디입니다. 이름·색·로고·문구는 스타벅스의 것을 쓰지 않았습니다.

## 다섯 단계

| 단계 | 페이지 | 가게 비유 | 주문이 저장되는 곳 | 해 볼 것 |
|---|---|---|---|---|
| 1 | `/1-front.html` | 매장만 있는 가게 | 브라우저 메모리 | 새로고침하면 사라짐, 다른 기기에서 안 보임 |
| 2 | `/2-backend.html` | 주방이 생긴 가게 | 서버 함수 메모리(`/api/v2/orders`) | 새로고침해도 남음, 서버가 잠들면 사라질 수 있음 |
| 3 | `/3-db.html` | 창고가 생긴 가게 | Supabase 표 `alphabucks_orders`(`/api/v3/orders`) | 다른 기기·다른 사람 주문도 보임 |
| 4 | `/4-login.html` | 회원 카드가 생긴 가게 | Supabase + 로그인(`/api/v4/*`) | 로그인해야 주문, 내 주문 강조, 남의 이름 가림 |
| 5 | `/5-shop.html`, `/5-barista.html` | 바리스타가 생긴 가게 | 같은 주문 표(`/api/v5/*`) | 손님 주문 → 바리스타 만들기 시작 → 완료 확인 |

- 체험용 계정: **test1 ~ test10**, 비밀번호는 아이디와 같습니다(예: test1 / test1).
- 2단계 서버 메모리는 Vercel 함수가 잠들거나 여러 대로 나뉘면 사라지거나 기기마다 다르게 보일 수 있습니다. 화면 안내 문구에도 그대로 적었습니다.
- 4단계 세션은 HMAC 서명 쿠키(HttpOnly · Secure · SameSite=Lax)이고, 비밀번호는 scrypt 해시로만 저장합니다.

5단계는 손님·바리스타 두 화면이 같은 창고를 씁니다. 손님은 로그인 없이 주문하며 취소 열쇠와 원래 이름을 브라우저에 저장합니다. 바리스타 계정은 **barista / barista**이며 기존 `/api/v4/login`으로 로그인합니다. 두 화면은 보이는 동안 5초마다 새로 읽고, 바리스타만 주문을 ‘주문 들어옴 → 만드는 중 → 완료’로 옮깁니다. 기존 DB는 `db/migrate-001-cancel.sql` → `db/migrate-002-barista.sql` → `node db/seed.mjs`가 출력한 SQL 순서로 적용하세요. 새 DB는 갱신된 `db/schema.sql` → seed SQL 순서입니다. DB가 없으면 서버 메모리로 대신하며 화면에 안내합니다.

## 폴더 구조

```
shared/            브라우저와 서버가 같이 쓰는 코드
  menu.js            데이터: 메뉴 6개, 잔 크기 3개, 제한값
  order-core.js      순수 로직: 이름·메뉴·잔 크기 검증, 가격 계산, 이름 가리기, 표시용 정리
public/            정적 화면(빌드 없음, 브라우저 ES 모듈)
  index.html, 1-front.html … 4-login.html, 5-shop.html, 5-barista.html
  css/base.css, css/parts.css
  js/copy.js         단계별 안내 문구
  js/stores/         memory.js(브라우저 메모리), api.js(fetch) — 같은 모양의 저장소
  js/ui/             공통 화면 부품과 5단계 내 주문·바리스타 주문판
  js/pages/          페이지별 시작 파일(저장소만 다르게 끼움)
  img/logo.png       로고(없으면 'AB' 원으로 대신), img/menu/<id>.png 메뉴 사진(없으면 색 원)
api/               Vercel Node 함수
  v2/orders.js, v3/orders.js, v4/{orders,login,logout,me}.js
  v5/{orders,status}.js
  _lib/              orders-handler, auth-handlers, repo-memory, repo-supabase(PostgREST),
                     session(HMAC 쿠키), password(scrypt), http(응답·횟수 제한), wiring(저장소 고르기)
db/schema.sql      표 두 개 + RLS
db/seed.mjs        체험 계정 INSERT 문 출력
scripts/serve.mjs  로컬 확인용 간단 서버
scripts/make-pages.mjs  public/*.html 껍데기 다시 만들기
tests/             node --test 시험
```

npm 의존성은 없습니다. Node 24 내장 기능(crypto, fetch, http)만 씁니다.

## 로컬 실행

```bash
node scripts/serve.mjs        # http://localhost:3000
```

환경 변수 없이도 1~5단계를 모두 눌러 볼 수 있습니다. DB 키가 없으면 3~5단계는 서버 메모리에 임시로 저장하고, 화면에 그 사실을 안내합니다. Vercel 환경과 똑같이 보려면 `npx vercel dev`를 씁니다.

```bash
node --test                   # 시험
node db/seed.mjs > seed.sql   # 체험 계정 SQL 만들기
```

## DB 준비(Supabase)

1. 새 DB는 SQL 편집기에서 `db/schema.sql`을 실행합니다. 기존 표는 `db/migrate-001-cancel.sql` 다음 `db/migrate-002-barista.sql`을 실행합니다.
2. `node db/seed.mjs`가 출력한 INSERT 문을 실행합니다.
3. 두 표 모두 RLS를 켜고 정책을 두지 않았으므로 서버의 service 키로만 읽고 쓸 수 있습니다.

## 환경 변수

| 이름 | 쓰는 곳 | 설명 |
|---|---|---|
| `SUPABASE_URL` | 3~5단계 | Supabase 프로젝트 주소 |
| `SUPABASE_SERVICE_KEY` | 3~5단계 | service role 키. 서버에서만 쓰고 브라우저로 보내지 않음 |
| `SESSION_SECRET` | 4·5단계 | 세션 쿠키 서명 키(긴 임의 문자열). Vercel에서는 없으면 로그인이 막힘 |
| `RESET_CODE` | 2~5단계 | 강사용 주문판 전체 비우기 코드. 설정되어 있을 때만 전체 비우기가 동작 |

## 남용 막기

- 이름 1~12자, 메뉴는 목록에 있는 것만, 잔 크기는 3개 중 하나. 가격은 서버가 다시 계산합니다.
- 주문 POST는 같은 IP에서 10초에 3번까지(함수 메모리 기준). 로그인은 10초에 5번까지.
- 1~4단계 주문판은 최근 30개를 보여 줍니다. 5단계는 보관된 주문 중 완료 칸의 최근 10건을 보여 줍니다. DB는 주문이 500개를 넘으면 삽입 뒤 오래된 것부터 지웁니다.
- 오류 메시지는 짧은 한국어로만 돌려주고 키나 스택은 보이지 않습니다.

## vercel.json이 있는 까닭

브라우저와 서버가 `shared/` 폴더를 같이 쓰기 때문에 정적 파일 루트를 저장소 전체(`.`)로 두고, `/`, `/*.html`, `/css`, `/js`, `/img` 주소를 `public/` 아래로 연결했습니다.

## 라이선스

MIT License © 2026 ALPACO. `LICENSE` 파일을 보세요.
