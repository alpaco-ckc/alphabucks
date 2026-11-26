// 주문판: 최근 주문 목록. 내 주문은 강조하고, 새 주문은 잠깐 떠오른다.
import { findMenu, toDisplayOrder } from '/shared/order-core.js';
import { h, icon, clear } from './dom.js';
import { menuThumb } from './menu-picker.js';

function ticket(order, isNew) {
  const d = toDisplayOrder(order);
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
  );
}

export function createOrderBoard({ title, onRefresh }) {
  const count = h('span', { class: 'board-count' });
  const list = h('ol', { class: 'tickets', 'aria-live': 'polite' });
  const notice = h('p', { class: 'board-notice', hidden: true });
  const refresh = onRefresh
    ? h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => onRefresh() },
      icon('refresh'), h('span', {}, '새로 보기'))
    : null;
  const el = h(
    'section',
    { class: 'panel board', 'aria-labelledby': 'board-title' },
    h('div', { class: 'panel-head' },
      h('h2', { id: 'board-title', class: 'panel-title' }, title, count),
      refresh),
    notice,
    list,
  );

  let seen = new Set();
  let first = true;

  return {
    el,
    render(orders) {
      count.textContent = orders.length ? `${orders.length}건` : '';
      if (orders.length === 0) {
        clear(list, h('li', { class: 'empty' },
          h('p', { class: 'empty-title' }, '아직 주문이 없어요'),
          h('p', {}, '첫 주문을 넣어 보세요.')));
      } else {
        clear(list, orders.map((o) => ticket(o, !first && !seen.has(o.id))));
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
  };
}
