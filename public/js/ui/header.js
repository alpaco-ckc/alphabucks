// 공통 머리글(로고 + 1~4단계 탭)과 바닥글.
import { h } from './dom.js';
import { STAGES } from '../copy.js';

function logo() {
  const wrap = h('span', { class: 'logo' });
  const img = h('img', { src: '/img/logo.png', alt: '', width: 40, height: 40 });
  img.addEventListener('error', () => {
    wrap.classList.add('logo-text');
    wrap.replaceChildren('AB');
  });
  wrap.append(img);
  return wrap;
}

export function renderHeader(current = 0) {
  const tabs = STAGES.map((s) => h(
    'a',
    { class: 'tab', href: s.href, 'aria-current': s.stage === current ? 'page' : null },
    h('span', { class: 'tab-num' }, String(s.stage)),
    h('span', { class: 'tab-label' }, s.tab),
  ));
  return h(
    'header',
    { class: 'topbar' },
    h(
      'div',
      { class: 'topbar-inner' },
      h('a', { class: 'brand', href: '/' }, logo(), h('span', { class: 'brand-name' }, '알파벅스')),
      h('nav', { class: 'tabs', 'aria-label': '단계' }, tabs),
    ),
  );
}

export function renderFooter() {
  return h(
    'footer',
    { class: 'footer' },
    h('p', {}, '알파벅스는 스타벅스와 관계없는 교육용 패러디예요.'),
    h('p', {}, '© 2026 ALPACO · MIT License'),
  );
}
