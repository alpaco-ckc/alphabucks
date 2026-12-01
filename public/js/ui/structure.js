// "이 버전의 구조" 그림과 "해 볼 것" 목록.
import { h, icon } from './dom.js';
import { LAYERS } from '../copy.js';

/** 쓰는 칸(1~stage)만 진하게. */
export function renderStructure(stage, { compact = false } = {}) {
  if (stage === 5) {
    return h('div', { class: `shared-structure${compact ? ' is-compact' : ''}` },
      h('div', { class: 'shared-screens' },
        h('span', {}, icon('screen'), '손님 화면'),
        h('span', {}, icon('screen'), '바리스타 화면')),
      h('p', { class: 'shared-storage' }, icon('database'), '같은 주방·창고(DB)'),
      compact ? null : h('p', { class: 'hint' }, '두 화면이 같은 주문을 읽고 상태를 나눠 봐요.'));
  }
  const items = LAYERS.map((layer, i) => {
    const on = i < stage;
    return h(
      'li',
      { class: `layer${on ? ' is-on' : ''}`, 'aria-label': `${layer.name}(${layer.tech}) ${on ? '사용' : '없음'}` },
      h('span', { class: 'layer-icon' }, icon(layer.icon, { size: compact ? 20 : 24 })),
      h('span', { class: 'layer-text' },
        h('span', { class: 'layer-name' }, layer.name),
        compact ? null : h('span', { class: 'layer-tech' }, layer.tech)),
    );
  });
  return h('ol', { class: `layers${compact ? ' layers-compact' : ''}` }, items);
}

export function renderTries(tries) {
  return h(
    'ul',
    { class: 'tries' },
    tries.map((t) => h('li', { class: 'try' }, h('span', { class: 'try-icon' }, icon(t.icon)), h('span', {}, t.text))),
  );
}
