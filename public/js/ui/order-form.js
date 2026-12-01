// 주문 양식: 이름(1~3·5단계) + 메뉴 + 잔 크기 + 합계 + 주문 단추.
// 4단계는 getAccountName을 넘겨 이름 칸을 없애고, 로그인 전에는 단추 대신 안내를 보여 준다.
import { LIMITS } from '/shared/menu.js';
import { validateOrder, calcPrice, formatWon, randomNickname } from '/shared/order-core.js';
import { h, icon } from './dom.js';
import { createMenuPicker } from './menu-picker.js';

export function createOrderForm({ getAccountName = null, onSubmit, lockedText = '' }) {
  const needName = !getAccountName;
  const nameInput = needName
    ? h('input', {
      id: 'order-name', name: 'name', type: 'text', class: 'input', autocomplete: 'nickname',
      maxLength: LIMITS.nameMax, placeholder: '비워 두면 별명을 붙여 줘요',
    })
    : null;
  const total = h('strong', { class: 'total-value' }, '메뉴를 골라 주세요');
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, '주문하기');
  const locked = h('p', { class: 'locked-note', hidden: true }, icon('lock'), h('span', {}, lockedText));

  const picker = createMenuPicker({ onChange: updateTotal });

  function updateTotal() {
    const { menuId, size } = picker.getValue();
    const price = calcPrice(menuId, size);
    total.textContent = price === null ? '메뉴를 골라 주세요' : formatWon(price);
  }

  function setStatus(message = '', kind = '') {
    status.textContent = message;
    status.className = `status${kind ? ` is-${kind}` : ''}`;
  }

  const form = h(
    'form',
    { class: 'order-form', novalidate: true },
    needName
      ? h('div', { class: 'field' },
        h('label', { class: 'field-label', for: 'order-name' }, '주문하는 사람'),
        nameInput,
        h('p', { class: 'hint' }, `주문판에 보일 이름이에요. ${LIMITS.nameMax}자까지, 비워 두면 "신난 알파카"처럼 별명을 붙여 줘요.`))
      : null,
    picker.el,
    h('div', { class: 'total' }, h('span', {}, '합계'), total),
    submit,
    locked,
    status,
  );

  let busy = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const choice = picker.getValue();
    let gaveNick = false;
    if (needName && !nameInput.value.trim() && choice.menuId) {
      nameInput.value = randomNickname();
      gaveNick = true;
    }
    const name = needName ? nameInput.value : getAccountName();
    const checked = validateOrder({ name, ...choice });
    if (!checked.ok) {
      setStatus(checked.error, 'error');
      if (needName && checked.error.startsWith('이름')) nameInput.focus();
      else if (!choice.menuId) picker.focusMenu();
      return;
    }
    busy = true;
    submit.disabled = true;
    submit.textContent = '주문 넣는 중…';
    setStatus('');
    try {
      await onSubmit(needName ? checked.value : { menuId: choice.menuId, size: choice.size });
      setStatus(gaveNick ? `"${nameInput.value}" 이름으로 주문을 넣었어요. 주문판을 확인해 보세요.` : '주문을 넣었어요. 주문판을 확인해 보세요.', 'ok');
    } catch (err) {
      setStatus(err.message || '주문을 넣지 못했어요.', 'error');
    } finally {
      busy = false;
      submit.disabled = false;
      submit.textContent = '주문하기';
    }
  });

  return {
    el: form,
    setStatus,
    /** 잠그면 주문 단추를 숨기고 안내 문구를 보여 준다. */
    setLocked(isLocked) {
      submit.hidden = isLocked;
      locked.hidden = !isLocked;
      if (isLocked) setStatus('');
    },
  };
}
