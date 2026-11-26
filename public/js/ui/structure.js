// "이 버전의 구조" 그림과 "해 볼 것" 목록.
import { h, icon } from './dom.js';
import { LAYERS } from '../copy.js';

/** 쓰는 칸(1~stage)만 진하게. */
export function renderStructure(stage, { compact = false } = {}) {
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
