# 5단계 구현 검토 자료

2026-12-01. `stage5-barista.md`와 위임 지시에 따라 구현했다. 기존 시험은 수정하지 않았다. 커밋·배포·DB 접속·브라우저 계정 로그인은 하지 않았다.

## 구현 내용

- 손님 주문은 로그인 없이 취소 열쇠로 구분한다. 바리스타 이외에는 서버가 이름을 가리며, 내 이름은 브라우저 저장값으로 복원한다.
- 상태는 received → making → done으로만 이동한다. 바리스타 권한을 서버에서 검사하고, 현재 상태를 조건으로 갱신해 동시 변경은 409로 반환한다.
- 손님 화면은 내 주문 진행 세 칸·완료 알림을 표시하고, 바리스타 화면은 상태별 세 칸과 최근 완료 10건을 표시한다. 두 화면은 보이는 동안 5초마다 읽는다.
- 오래된 미완료 주문이 최근 30건 밖으로 밀려도 조회·상태 변경에서 누락되지 않게 5단계는 보관 한도까지 읽고, 상태 변경은 id·stage로 정확히 조회한다.
- 세션에 role을 추가하고, 메모리 체험 계정·seed에 barista 역할을 추가했다. schema와 기존 DB용 migrate-002, 로컬 서버 경로·HTML 생성·Vercel rewrite·첫 화면 안내도 갱신했다.

## 검사 결과

| 검사 | 결과 |
|---|---|
| 구현 전 `node --test tests/stage5.test.mjs` | status-handler.js 부재로 실패 확인 |
| `node --test tests/stage5.test.mjs tests/stage5-extra.test.mjs` | 17/17 통과: 지정 시험 11개 + 추가 시험 6개 |
| 최종 `node --test` | **52개 중 50개 통과, 2개 실패** |
| `node scripts/make-pages.mjs` | 7개 HTML 생성 성공 |
| `node --check` | api·shared·public/js·scripts의 42개 파일 통과 |
| `git diff --check` | 통과 |
| seed SQL 출력 검사 | INSERT 11개: customer 10개, barista 1개. DB에 실행하지 않음 |
| Impeccable 기계 검사 | 해당 실행 시 발견 목록 `[]` |

전체 시험의 실패는 아래 두 기존 고정 비교와 새 명세의 충돌이다. 테스트 우회나 비열거 속성 등으로 숨기지 않았다.

- `tests/api-handlers.test.mjs:111`: 로그인 응답 user를 `{ id: 'test1', name: 'test1' }`로 고정 비교한다. 새 필수 응답에는 `role: 'customer'`가 추가된다.
- `tests/auth-lib.test.mjs:53`: 기존 role 없는 세션의 반환값을 `{ id: 'test3', name: 'test3' }`로 고정 비교한다. 새 필수 기본값 `role: 'customer'`가 추가된다.

추가 시험은 실제 동시 요청의 200/409 분기, 잘못된 JSON·상태와 제한 초과, 취소 열쇠만으로 소유권 판단, 오래된 미완료 주문, Supabase 정확 조회·빈 PATCH·역할 조회, 이름 복원·완료 알림 1회·저장 차단 내성을 검사한다.

## 브라우저에서 확인한 범위

- 로컬 실제 손님 화면에서 이름·메뉴·잔 크기를 선택해 주문했다. 내 이름과 메뉴, 세 칸 진행 표시가 생성됐다.
- 손님 화면 DOM 측정에서 390·768·1024·1366·1440·1920px 모두 가로 넘침 0이었다. 1440px의 누르는 단추는 높이 44~54px, 진행 표시 글자는 16px였다.
- 실제 바리스타 페이지의 비로그인 상태에서 주문판이 숨겨지고 `바리스타 계정으로 로그인하세요(barista / barista)`가 표시됨을 확인했다.
- 최종 접근성 보강으로 단계 탭 글자를 16px로 맞추고, 상태 변경 단추에 주문 이름·메뉴가 포함된 접근 가능한 이름을 달았다. 바뀐 내용이 없는 자동 조회는 DOM을 다시 만들지 않는다.

## 미확인·필요한 일

- **실제 이미지 렌더 검증은 미완료다.** Ego의 screenshot이 최초·재시도 모두 15초 시간 초과됐다. 별도 agent-browser 열기는 `MCP tool call requires approval, but approval policy is never`로 거부됐다. 이 경로를 우회하지 않았다.
- 바리스타 주문판의 테스트 데이터 렌더·1024px 세 칸·390px 세로 배치와 최종 글자 변경 후 화면을 Claude가 캡처로 확인해야 한다. CSS 구현과 DOM 사전 측정만으로 이미지 검증을 통과했다고 보지 않는다.
- 브라우저 로그인과 두 화면 간 실제 상태 변경은 수행하지 않았다. 권한·상태 변경은 격리된 단위 시험으로 확인했다.
- Supabase SQL 실행·DB 연동·Vercel 배포·운영 화면 확인은 하지 않았다. 기존 DB 적용 순서는 migrate-001 → migrate-002 → seed SQL이다.
- Claude가 두 기존 시험과 새 role 명세의 불일치를 정리한 뒤 전체 시험, 독립 검증·다른 모델 검토를 진행해야 한다.
- 로컬 QA 서버는 중지했다. Ego 작업공간 3의 종료 요청은 bootstrap 연결 실패로 종료 여부가 미확인이다. 확인 후 필요하면 이 작업공간만 닫는다.

## 변경 파일 목록

- `README.md`, `vercel.json`, `shared/order-core.js`
- `api/_lib/auth-handlers.js`, `api/_lib/orders-handler.js`, `api/_lib/repo-memory.js`, `api/_lib/repo-supabase.js`, `api/_lib/session.js`, `api/_lib/wiring.js`, `api/_lib/status-handler.js`
- `api/v5/orders.js`, `api/v5/status.js`
- `db/schema.sql`, `db/seed.mjs`, `db/migrate-002-barista.sql`
- `public/5-shop.html`, `public/5-barista.html`, `public/css/parts.css`, `public/js/copy.js`
- `public/js/pages/home.js`, `public/js/pages/stage5-shop.js`, `public/js/pages/stage5-barista.js`
- `public/js/stores/api.js`, `public/js/stores/stage5-shop.js`
- `public/js/ui/header.js`, `public/js/ui/login-panel.js`, `public/js/ui/order-board.js`, `public/js/ui/order-form.js`, `public/js/ui/page.js`, `public/js/ui/structure.js`, `public/js/ui/my-orders.js`, `public/js/ui/barista-board.js`
- `scripts/make-pages.mjs`, `scripts/serve.mjs`, `tests/stage5-extra.test.mjs`
- `docs/features/stage5-verification.md`（이 검토 자료）

Modern Web Guidance에서는 background processing 가이드를 확인했으나 화면 밖 렌더 작업용 API는 적용하지 않았다. accessibility 가이드의 “Disambiguate controls that look visually identical”에 따라 이름이 같은 상태 단추를 주문 이름·메뉴로 구분했고, 진행 목록의 의미와 완료 알림의 role=status를 유지했다.
