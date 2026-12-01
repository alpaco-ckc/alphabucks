// 주문판: 최근 주문 목록. 내 주문은 강조하고 [취소] 단추를 달며, 비우기 기능을 제공한다.
import { findMenu, toDisplayOrder, STATUS_LABEL } from '/shared/order-core.js';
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
      h('p', { class: 'ticket-menu' }, `${d.menuName} · ${d.sizeLabel}`),
      order.status ? h('span', { class: 'status-tag' }, STATUS_LABEL[order.status]) : null),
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

// 수업 시연용: 서버가 다시 켜지는 순간(재배포, 오래 안 씀)을 흉내 낸다.
function createRestartBox({ stage, onRestart }) {
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const btn = h('button', { type: 'button', class: 'btn btn-quiet restart-btn' }, icon('refresh'), h('span', {}, '서버 다시 켜기'));
  btn.addEventListener('click', async () => {
    if (stage === 2 && !globalThis.confirm('모든 사람의 2단계 주문이 지워집니다. 서버를 다시 켤까요?')) return;
    btn.disabled = true;
    status.textContent = '';
    status.className = 'status';
    try {
      const r = await onRestart();
      status.textContent = r.cleared
        ? '서버를 다시 켰어요. 서버 메모리(주방 메모)에 있던 주문이 모두 지워졌어요.'
        : `서버를 다시 켰어요. 주문은 창고(DB)에 있어서 그대로 남아 있어요(${r.kept}건).`;
      status.className = `status ${r.cleared ? 'is-error' : 'is-ok'}`;
    } catch (err) {
      status.textContent = err.message || '서버를 다시 켜지 못했어요.';
      status.className = 'status is-error';
    } finally {
      btn.disabled = false;
    }
  });
  return h(
    'div',
    { class: 'restart-box' },
    h('p', { class: 'restart-text' },
      h('strong', {}, '서버가 다시 켜지면?'),
      ' 새로 배포하거나 한동안 아무도 안 쓰면 서버가 새로 켜집니다. 눌러서 그 순간을 흉내 내 보세요.'),
    btn,
    status,
  );
}

export function createOrderBoard({
  title,
  stage = 1,
  onRefresh = null,
  onCancel = null,
  onClearMine = null,
  onResetAll = null,
  onRestart = null,
}) {
  const count = h('span', { class: 'board-count' });
  const list = h('ol', { class: 'tickets', 'aria-live': stage === 5 ? 'off' : 'polite' });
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
    onRestart ? createRestartBox({ stage, onRestart }) : null,
    resetDetails,
  );

  let seen = new Set();
  let first = true;
  let signature = '';

  return {
    el,
    render(orders) {
      const next = JSON.stringify(orders);
      if (stage === 5 && signature === next) return;
      signature = next;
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
      signature = '';
      clear(list, h('li', { class: 'empty' }, h('p', {}, '주문판을 불러오는 중이에요…')));
    },
    setError(message) {
      signature = '';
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
