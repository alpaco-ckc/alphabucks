// 첫 화면: 다섯 단계를 가게 비유로 소개하고 각 페이지로 보낸다.
import { h, icon } from '../ui/dom.js';
import { renderHeader, renderFooter } from '../ui/header.js';
import { renderStructure } from '../ui/structure.js';
import { STAGES } from '../copy.js';

function stageCard(s) {
  return h(
    'li',
    { class: `stage-card stage-${s.stage}` },
    h('a', { class: 'stage-link', href: s.href },
      h('span', { class: 'stage-num', 'aria-hidden': 'true' }, String(s.stage)),
      h('h2', { class: 'stage-title' }, s.analogy),
      h('p', { class: 'stage-tech' }, `${s.stage}단계 · ${s.title}`),
      h('p', { class: 'stage-summary' }, s.summary),
      renderStructure(s.stage, { compact: true }),
      h('span', { class: 'btn btn-primary stage-go' }, h('span', {}, `${s.stage}단계 열기`), icon('arrow'))),
    s.baristaHref ? h('a', { class: 'btn btn-quiet barista-shortcut', href: s.baristaHref }, '바리스타 화면 바로가기') : null,
  );
}

document.getElementById('app').replaceChildren(
  renderHeader(0),
  h('main', { class: 'wrap' },
    h('section', { class: 'hero' },
      h('h1', { class: 'hero-title' }, '커피 한 잔으로 배우는 웹 서비스의 네 층'),
      h('p', { class: 'hero-lead' },
        '알파벅스는 커피 주문 앱이에요. 다섯 단계로 기능을 하나씩 덧붙여요. ',
        '매장만 있던 가게에 주방, 창고, 회원 카드, 바리스타가 생기면 무엇이 달라지는지 직접 눌러 보세요.')),
    h('ol', { class: 'stage-list' }, STAGES.map(stageCard)),
    h('p', { class: 'note' }, icon('info'),
      h('span', {}, '1~4단계는 주문을 어디에 적고 누가 주문했는지 알아 가요. 5단계는 손님과 바리스타가 같은 주문을 함께 다뤄요.'))),
  renderFooter(),
);
