import { STATUSES, STATUS_LABEL, nextStatus, toDisplayOrder } from '/shared/order-core.js';
import { h, clear, icon } from './dom.js';

export function createBaristaBoard({ onMove, onRefresh }) {
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const notice = h('p', { class: 'board-notice', hidden: true });
  const columns = h('div', { class: 'barista-columns' });
  const refresh = h('button', { type: 'button', class: 'btn btn-quiet', onClick: onRefresh }, icon('refresh'), '새로 보기');
  const el = h('section', { class: 'barista-board', hidden: true, 'aria-labelledby': 'barista-board-title' },
    h('div', { class: 'panel-head' },
      h('h2', { class: 'panel-title', id: 'barista-board-title' }, '음료 만들기'), refresh),
    notice, status, columns);
  let signature = '';
  const moving = new Set(); // 주문별로 막는다(다른 주문 단추는 바로 누를 수 있게)
  function card(order) {
    const d = toDisplayOrder(order);
    const to = nextStatus(order.status);
    const button = to ? h('button', {
      type: 'button', class: 'btn btn-primary',
      'aria-label': `${d.name} ${d.menuName} ${to === 'making' ? '만들기 시작' : '완료'}`,
    },
      to === 'making' ? '만들기 시작' : '완료') : null;
    button?.addEventListener('click', async () => {
      if (moving.has(order.id)) return;
      moving.add(order.id);
      button.disabled = true;
      status.textContent = '';
      try {
        await onMove(order.id, to);
        status.className = 'status is-ok';
        status.textContent = `${d.name} 주문을 ${STATUS_LABEL[to]} 상태로 옮겼어요.`;
      } catch (err) {
        status.className = 'status is-error';
        status.textContent = err.message;
      } finally {
        moving.delete(order.id);
        button.disabled = false;
        if (!button.isConnected && document.activeElement === document.body) refresh.focus({ preventScroll: true });
      }
    });
    return h('li', { class: 'ticket barista-ticket' },
      h('h4', { class: 'ticket-name' }, d.name),
      h('p', { class: 'ticket-menu' }, `${d.menuName} · ${d.sizeLabel}`),
      h('p', { class: 'ticket-time' }, `주문 시각 ${d.timeText}`), button);
  }
  return {
    el,
    render(orders, fallbackNote = '') {
      if (status.classList.contains('is-error')) status.textContent = '';
      notice.textContent = fallbackNote;
      notice.hidden = !fallbackNote;
      const next = JSON.stringify(orders);
      if (next === signature) return;
      signature = next;
      clear(columns, STATUSES.map((state) => {
        const rows = orders.filter((o) => o.status === state).sort((a, b) =>
          String(b.statusAt ?? b.createdAt).localeCompare(String(a.statusAt ?? a.createdAt)) || b.id - a.id);
        const shown = state === 'done' ? rows.slice(0, 10) : rows;
        return h('section', { class: 'panel barista-column', 'aria-labelledby': `column-${state}` },
          h('h3', { class: 'panel-title', id: `column-${state}` },
            state === 'done' ? '완료' : STATUS_LABEL[state], h('span', { class: 'board-count' }, `${shown.length}건`)),
          state === 'done' ? h('p', { class: 'hint' }, '최근 완료 10건까지 보여요.') : null,
          h('ol', { class: 'barista-tickets', role: 'list' }, shown.length ? shown.map(card)
            : h('li', { class: 'empty' }, '이 칸에는 주문이 없어요.')));
      }));
    },
    setError(message) { status.className = 'status is-error'; status.textContent = message; },
    reset() { signature = ''; clear(columns); status.textContent = ''; notice.hidden = true; },
  };
}
