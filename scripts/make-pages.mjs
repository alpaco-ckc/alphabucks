// public/*.html을 같은 머리 부분으로 만든다. 실행: node scripts/make-pages.mjs
// (페이지 HTML은 빈 껍데기이고 내용은 public/js/pages/*.js가 그린다.)
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PAGES = [
  ['index.html', '알파벅스 · 커피 한 잔으로 배우는 웹 서비스', 'home.js'],
  ['1-front.html', '1단계 프론트엔드만 · 알파벅스', 'stage1.js'],
  ['2-backend.html', '2단계 백엔드 추가 · 알파벅스', 'stage2.js'],
  ['3-db.html', '3단계 DB 추가 · 알파벅스', 'stage3.js'],
  ['4-login.html', '4단계 로그인 추가 · 알파벅스', 'stage4.js'],
  ['5-shop.html', '5단계 손님 화면 · 알파벅스', 'stage5-shop.js'],
  ['5-barista.html', '5단계 바리스타 화면 · 알파벅스', 'stage5-barista.js'],
];

export function pageHtml(title, entry) {
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="프론트엔드, 백엔드, DB, 로그인의 차이를 커피 주문으로 체험하는 교육용 예제">
  <meta name="theme-color" content="#0B5D45">
  <link rel="icon" type="image/png" href="/img/logo.png">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
  <link rel="stylesheet" href="/css/base.css">
  <link rel="stylesheet" href="/css/parts.css">
  <script type="module" src="/js/pages/${entry}"></script>
</head>
<body>
  <div id="app"></div>
  <noscript><p class="noscript">이 예제는 자바스크립트가 켜져 있어야 움직여요.</p></noscript>
</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL('../public/', import.meta.url);
  for (const [file, title, entry] of PAGES) {
    await writeFile(new URL(file, dir), pageHtml(title, entry), 'utf8');
    console.log(`wrote public/${file}`);
  }
}
