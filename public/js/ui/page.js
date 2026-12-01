// 단계 페이지 조립. 저장소·문구와 선택 부품을 다르게 넘긴다.
import { h, icon } from './dom.js';
import { renderHeader, renderFooter } from './header.js';
import { renderStructure, renderTries } from './structure.js';
import { createOrderForm } from './order-form.js';
import { createOrderBoard } from './order-board.js';
import { createLoginPanel } from './login-panel.js';
import { stageCopy, MEMORY_FALLBACK_NOTE } from '../copy.js';

const POLL_MS = 10_000;

function intro(copy) {
  return h(
    'section',
    { class: 'intro' },
    h('div', { class: 'intro-text' },
      h('h1', { class: 'intro-title' }, `${copy.stage}단계 · ${copy.title}`),
      h('p', { class: 'intro-lead' }, copy.lead)),
    h('div', { class: 'intro-grid' },
      h('div', { class: 'sheet' },
        h('h2', { class: 'sheet-title' }, '이 버전의 구조'),
        renderStructure(copy.stage)),
      h('div', { class: 'sheet' },
        h('h2', { class: 'sheet-title' }, '해 볼 것'),
        renderTries(copy.tries))),
    h('p', { class: 'note' }, icon('info'), h('span', {}, copy.note)),
    copy.baristaHref ? h('a', { class: 'btn btn-quiet stage-screen-link', href: copy.baristaHref }, '바리스타 화면 열기') : null,
  );
}

/**
 * @param {{ stage: number, store: object, auth?: object }} o
 */
export function mountStagePage({ stage, store, auth = null, beforeWork = null, onOrders = () => {}, pollMs = POLL_MS }) {
  const copy = stageCopy(stage);
  const root = document.getElementById('app');
  let panel = null;
  let loadRevision = 0;

  const board = createOrderBoard({
    title: copy.boardTitle,
    stage,
    onRefresh: stage > 1 ? () => load() : null,
    onCancel: async (order) => {
      await store.remove(order.id);
      await load({ quiet: true });
    },
    onClearMine: async (orders) => {
      await store.clearMine(orders);
      await load({ quiet: true });
    },
    onRestart: stage === 2 || stage === 3
      ? async () => {
        const result = await store.restart();
        await load({ quiet: true });
        return result;
      }
      : null,
    onResetAll: async (resetCode) => {
      await store.clearAll(resetCode);
      await load({ quiet: true });
    },
  });

  async function load({ quiet = false } = {}) {
    const revision = ++loadRevision;
    if (!quiet) board.setLoading();
    try {
      const { orders, storage } = await store.list();
      if (revision !== loadRevision) return;
      board.setStatus('');
      board.render(orders);
      onOrders(orders);
      board.setNotice(stage >= 3 && storage === 'memory' ? MEMORY_FALLBACK_NOTE : '');
    } catch (err) {
      if (!quiet) board.setError(err.message);
      else board.setStatus(err.message, 'error');
    }
  }

  const form = createOrderForm({
    getAccountName: auth ? () => panel?.user?.name ?? '' : null,
    lockedText: '위에서 로그인하면 주문할 수 있어요.',
    onSubmit: async (input) => {
      await store.add(input);
      await load({ quiet: true });
    },
  });

  const orderPanel = h(
    'section',
    { class: 'panel order', 'aria-labelledby': 'order-title' },
    h('div', { class: 'panel-head' }, h('h2', { id: 'order-title', class: 'panel-title' }, '주문하기')),
  );

  if (auth) {
    panel = createLoginPanel({
      auth,
      onChange: (user) => {
        form.setLocked(!user);
        load({ quiet: true });
      },
    });
    orderPanel.append(panel.el);
    form.setLocked(true);
  }
  orderPanel.append(form.el);

  root.replaceChildren(
    renderHeader(stage),
    h('main', { class: `wrap${stage === 5 ? ' stage-five' : ''}` }, intro(copy), beforeWork, h('div', { class: 'work' }, orderPanel, board.el)),
    renderFooter(),
  );

  load();
  panel?.start();

  // 2~5단계: 다른 탭·기기 주문을 보려고 화면이 보일 때만 가끔 새로 읽는다.
  if (stage > 1) {
    setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true });
    }, pollMs);
  }
}
