// 메뉴 카드 6장과 잔 크기 고르기. 누를 수 있는 카드는 라디오 버튼을 감싼 label이다.
import { MENU, SIZES } from '/shared/menu.js';
import { formatWon } from '/shared/order-core.js';
import { h, icon } from './dom.js';

/** 메뉴 사진. 파일이 없으면 메뉴 색 원으로 바꾼다. */
export function menuThumb(menu, size = 'lg') {
  const wrap = h('span', { class: `thumb thumb-${size}` });
  wrap.style.setProperty('--tone', menu?.tone ?? '#777');
  if (!menu) return wrap;
  const img = h('img', { src: `/img/menu/${menu.id}.png`, alt: '', loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => {
    img.remove();
    wrap.classList.add('is-empty');
  });
  wrap.append(img);
  return wrap;
}

function menuCard(menu, name) {
  return h(
    'label',
    { class: 'menu-card' },
    h('input', { type: 'radio', name, value: menu.id, class: 'sr-only', required: true }),
    h('span', { class: 'menu-check' }, icon('check', { size: 16 })),
    menuThumb(menu),
    h('span', { class: 'menu-name' }, menu.name),
    h('span', { class: 'menu-price' }, formatWon(menu.price)),
    h('span', { class: 'menu-desc' }, menu.desc),
  );
}

function sizeChip(size, name, checked) {
  return h(
    'label',
    { class: 'size-chip' },
    h('input', { type: 'radio', name, value: size.id, class: 'sr-only', checked }),
    h('span', { class: 'size-label' }, size.label),
    h('span', { class: 'size-extra' }, size.extra ? `+${formatWon(size.extra)}` : '기본'),
  );
}

export function createMenuPicker({ onChange = () => {} } = {}) {
  const menuName = 'menu';
  const sizeName = 'size';
  const el = h(
    'div',
    { class: 'picker' },
    h('fieldset', { class: 'field' },
      h('legend', { class: 'field-label' }, '메뉴'),
      h('div', { class: 'menu-grid' }, MENU.map((m) => menuCard(m, menuName)))),
    h('fieldset', { class: 'field' },
      h('legend', { class: 'field-label' }, '잔 크기'),
      h('div', { class: 'size-row' }, SIZES.map((s) => sizeChip(s, sizeName, s.id === 'M')))),
  );
  el.addEventListener('change', () => onChange());

  return {
    el,
    getValue() {
      return {
        menuId: el.querySelector(`input[name="${menuName}"]:checked`)?.value ?? '',
        size: el.querySelector(`input[name="${sizeName}"]:checked`)?.value ?? '',
      };
    },
    focusMenu() {
      el.querySelector(`input[name="${menuName}"]`)?.focus();
    },
  };
}
