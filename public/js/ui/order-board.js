// 주문판: 최근 주문 목록. 내 주문은 강조하고 [취소] 단추를 달며, 비우기 기능을 제공한다.
import { findMenu, toDisplayOrder } from '/shared/order-core.js';
import { h, icon, clear } from './dom.js';
import { menuThumb } from './menu-picker.js';

function ticket(order, isNew, onCancel) {
  const d = toDisplayOrder(order);
  const cancelBtn = d.mine && onCancel
    ? h('button', {
      type: 'button',
      class: 'btn btn-cancel',
      'aria-label': `${d.name} ${d.menuName} 주문 취소`,
      onClick: async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        try {
          await onCancel(order);
        } finally {
          btn.disabled = false;
        }
      },
    }, '취소')
    : null;

  return h(
    'li',
    { class: `ticket${d.mine ? ' is-mine' : ''}${isNew ? ' is-new' : ''}` },
    menuThumb(findMenu(order.menuId), 'sm'),
    h('div', { class: 'ticket-main' },
      h('p', { class: 'ticket-name' },
        h('span', {}, d.name),
        d.mine ? h('span', { class: 'tag' }, '내 주문') : null),
      h('p', { class: 'ticket-menu' }, `${d.menuName} · ${d.sizeLabel}`)),
    h('div', { class: 'ticket-side' },
      h('p', { class: 'ticket-price' }, d.priceText),
      h('p', { class: 'ticket-time' }, d.timeText)),
    cancelBtn,
  );
}

function createResetDetails({ stage, onResetAll }) {
  const needCode = stage > 1;
  const codeInput = needCode
    ? h('input', {
      type: 'password',
      name: 'resetCode',
      class: 'input board-reset-input',
      placeholder: '강사용 코드 입력',
      'aria-label': '강사용 코드',
      autocomplete: 'off',
    })
    : null;
  const submitBtn = h('button', { type: 'submit', class: 'btn btn-danger-quiet' }, '모두 비우기');
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });

  function setResetStatus(message = '', kind = '') {
    status.textContent = message;
    status.className = `status${kind ? ` is-${kind}` : ''}`;
  }

  const form = h(
    'form',
    { class: 'board-reset-body', novalidate: true },
    needCode
      ? null
      : h('p', { class: 'hint' }, '1단계는 코드 없이 이 탭의 주문만 모두 비워요.'),
    h('div', { class: 'board-reset-row' }, codeInput, submitBtn),
    status,
  );

  let busy = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !onResetAll) return;
    const code = needCode ? codeInput.value : '';
    busy = true;
    submitBtn.disabled = true;
    setResetStatus('');
    try {
      await onResetAll(code);
      if (codeInput) codeInput.value = '';
      setResetStatus('이 단계 주문판을 모두 비웠어요.', 'ok');
    } catch (err) {
      setResetStatus(err.message || '주문판을 비우지 못했어요.', 'error');
    } finally {
      busy = false;
      submitBtn.disabled = false;
    }
  });

  return h(
    'details',
    { class: 'board-reset' },
    h('summary', { class: 'board-reset-summary' }, '강사용: 이 단계 주문판 모두 비우기'),
    form,
  );
}

export function createOrderBoard({
  title,
  stage = 1,
  onRefresh = null,
  onCancel = null,
  onClearMine = null,
  onResetAll = null,
}) {
  const count = h('span', { class: 'board-count' });
  const list = h('ol', { class: 'tickets', 'aria-live': 'polite' });
  const notice = h('p', { class: 'board-notice', hidden: true });
  const boardStatus = h('p', { class: 'status board-status', role: 'status', 'aria-live': 'polite' });
  let currentOrders = [];

  function setBoardStatus(message = '', kind = '') {
    boardStatus.textContent = message;
    boardStatus.className = `status board-status${kind ? ` is-${kind}` : ''}`;
  }

  async function handleCancel(order) {
    if (!onCancel) return;
    setBoardStatus('');
    try {
      await onCancel(order);
    } catch (err) {
      setBoardStatus(err.message || '주문을 취소하지 못했어요.', 'error');
    }
  }

  const clearMineBtn = onClearMine
    ? h('button', {
      type: 'button',
      class: 'btn btn-quiet btn-clear-mine',
      hidden: true,
      onClick: async () => {
        clearMineBtn.disabled = true;
        setBoardStatus('');
        try {
          await onClearMine(currentOrders);
        } catch (err) {
          setBoardStatus(err.message || '내 주문을 지우지 못했어요.', 'error');
        } finally {
          clearMineBtn.disabled = false;
        }
      },
    }, '내 주문 모두 지우기')
    : null;

  const refresh = onRefresh
    ? h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => onRefresh() },
      icon('refresh'), h('span', {}, '새로 보기'))
    : null;

  const resetDetails = onResetAll ? createResetDetails({ stage, onResetAll }) : null;

  const el = h(
    'section',
    { class: 'panel board', 'aria-labelledby': 'board-title' },
    h('div', { class: 'panel-head' },
      h('h2', { id: 'board-title', class: 'panel-title' }, title, count),
      h('div', { class: 'board-actions' }, clearMineBtn, refresh)),
    notice,
    boardStatus,
    list,
    resetDetails,
  );

  let seen = new Set();
  let first = true;

  return {
    el,
    render(orders) {
      currentOrders = orders;
      count.textContent = orders.length ? `${orders.length}건` : '';
      const hasMine = orders.some((o) => o.mine);
      if (clearMineBtn) clearMineBtn.hidden = !hasMine;
      if (orders.length === 0) {
        clear(list, h('li', { class: 'empty' },
          h('p', { class: 'empty-title' }, '아직 주문이 없어요'),
          h('p', {}, '첫 주문을 넣어 보세요.')));
      } else {
        clear(list, orders.map((o) => ticket(o, !first && !seen.has(o.id), onCancel ? handleCancel : null)));
      }
      seen = new Set(orders.map((o) => o.id));
      first = false;
    },
    setLoading() {
      clear(list, h('li', { class: 'empty' }, h('p', {}, '주문판을 불러오는 중이에요…')));
    },
    setError(message) {
      clear(list, h('li', { class: 'empty is-error' },
        h('p', { class: 'empty-title' }, '주문판을 불러오지 못했어요'),
        h('p', {}, message)));
    },
    setNotice(text) {
      notice.textContent = text || '';
      notice.hidden = !text;
    },
    setStatus: setBoardStatus,
  };
}
