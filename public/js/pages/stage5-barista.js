import { h } from '../ui/dom.js';
import { renderHeader, renderFooter } from '../ui/header.js';
import { createLoginPanel } from '../ui/login-panel.js';
import { createBaristaBoard } from '../ui/barista-board.js';
import { createAuthApi, requestJson } from '../stores/api.js';
import { MEMORY_FALLBACK_NOTE } from '../copy.js';

let user = null;
let revision = 0;
let loading = false;
const guidance = h('p', { class: 'status', role: 'status' }, '바리스타 계정으로 로그인하세요(barista / barista)');
const board = createBaristaBoard({
  onRefresh: () => load(),
  onMove: async (id, to) => {
    try {
      await requestJson('/api/v5/status', { method: 'POST', body: JSON.stringify({ id, to }) });
      await load();
    } catch (err) {
      if (err.status === 403) await login.start();
      throw err;
    }
  },
});
async function load() {
  if (user?.role !== 'barista' || loading) return;
  const version = revision;
  loading = true;
  try {
    const data = await requestJson('/api/v5/orders');
    if (version !== revision) return;
    board.render(data.orders ?? [], data.storage === 'memory' ? MEMORY_FALLBACK_NOTE : '');
  } catch (err) {
    if (version === revision) board.setError(err.message);
  } finally { loading = false; }
}
const login = createLoginPanel({
  auth: createAuthApi('/api/v4'), account: 'barista', accountTitle: '바리스타 계정: barista / barista',
  memberText: ' 님으로 로그인했어요',
  onChange: (next) => {
    revision++;
    user = next;
    board.reset();
    board.el.hidden = user?.role !== 'barista';
    guidance.hidden = user?.role === 'barista';
    guidance.textContent = user ? '바리스타 계정만 열 수 있어요' : '바리스타 계정으로 로그인하세요(barista / barista)';
    if (!board.el.hidden) load();
  },
});
document.getElementById('app').replaceChildren(renderHeader(5),
  h('main', { class: 'wrap stage-five' },
    h('section', { class: 'intro-text' },
      h('h1', { class: 'intro-title' }, '5단계 · 바리스타 화면'),
      h('p', { class: 'intro-lead' }, '주문을 확인하고 만들기 시작·완료를 눌러 주세요. 손님 화면도 5초마다 새로 읽어요.'),
      h('a', { class: 'btn btn-quiet stage-screen-link', href: '/5-shop.html' }, '손님 화면 열기')),
    h('section', { class: 'panel barista-login', 'aria-label': '바리스타 로그인' }, login.el, guidance), board.el),
  renderFooter());
login.start();
setInterval(() => { if (document.visibilityState === 'visible') load(); }, 5000);
