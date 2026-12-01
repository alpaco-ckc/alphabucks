import { STATUSES, STATUS_LABEL, toDisplayOrder } from '/shared/order-core.js';
import { h, clear } from './dom.js';

export function createMyOrders() {
  let signature = '';
  const notice = h('p', { class: 'status is-ok', role: 'status', 'aria-live': 'polite' });
  const list = h('div', { class: 'my-order-list' });
  const el = h('section', { class: 'panel my-orders', 'aria-labelledby': 'my-orders-title' },
    h('h2', { class: 'panel-title', id: 'my-orders-title' }, '내 주문'), notice, list);
  return {
    el,
    render(orders, completed = false) {
      if (completed) notice.textContent = '방금 음료가 나왔어요';
      const mine = orders.filter((o) => o.mine);
      const next = JSON.stringify(mine);
      if (signature === next) return;
      signature = next;
      clear(list, mine.length ? mine.map((order) => {
        const d = toDisplayOrder(order);
        const current = STATUSES.indexOf(order.status);
        return h('article', { class: 'my-order' },
          h('h3', {}, `${d.name} · ${d.menuName} · ${d.sizeLabel}`),
          h('ol', { class: 'order-progress', role: 'list', 'aria-label': `주문 상태: ${STATUS_LABEL[order.status]}` },
            STATUSES.map((status, i) => h('li', {
              class: `progress-step${i <= current ? ' is-reached' : ''}`,
              'aria-current': i === current ? 'step' : null,
            }, h('span', { class: 'progress-number', 'aria-hidden': 'true' }, String(i + 1)), STATUS_LABEL[status]))));
      }) : h('p', { class: 'hint' }, '주문하면 이곳에서 음료가 나오는 과정을 볼 수 있어요.'));
    },
  };
}
