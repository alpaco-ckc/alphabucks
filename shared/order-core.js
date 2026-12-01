// 순수 로직: 검증, 가격 계산, 표시용 정리. 네트워크·파일·DOM을 쓰지 않는다.
// 브라우저(public/js)와 서버(api/)가 같은 파일을 쓴다.
import { MENU, SIZES, LIMITS, NICK_WORDS } from './menu.js';

export const STATUSES = Object.freeze(['received', 'making', 'done']);
export const STATUS_LABEL = Object.freeze({
  received: '주문 들어옴', making: '만드는 중', done: '음료 나왔어요',
});

export function nextStatus(from) {
  return from === 'received' ? 'making' : from === 'making' ? 'done' : null;
}

export function canMove(from, to) {
  return STATUSES.includes(to) && nextStatus(from) === to;
}

export const ERRORS = Object.freeze({
  name: `이름은 1~${LIMITS.nameMax}자로 적어 주세요.`,
  menu: '메뉴를 다시 골라 주세요.',
  size: '잔 크기를 다시 골라 주세요.',
});

export function findMenu(menuId) {
  return MENU.find((m) => m.id === menuId) ?? null;
}

export function findSize(sizeId) {
  return SIZES.find((s) => s.id === sizeId) ?? null;
}

/** 글자 수는 화면에 보이는 글자 기준(한글·이모지 1자). */
export function charCount(text) {
  return [...text].length;
}

export function validateName(raw) {
  if (typeof raw !== 'string') return { ok: false, error: ERRORS.name };
  const value = raw.replace(/\s+/g, ' ').trim();
  // 제어 문자·꺾쇠는 받지 않는다(화면은 textContent로 그리지만 한 번 더 막는다).
  if (/[\u0000-\u001f\u007f<>]/.test(value)) return { ok: false, error: ERRORS.name };
  const n = charCount(value);
  if (n < 1 || n > LIMITS.nameMax) return { ok: false, error: ERRORS.name };
  return { ok: true, value };
}

/** 이름을 비웠을 때 붙일 별명. rand는 0 이상 1 미만을 돌려주는 함수(시험에서 고정값을 넣는다). */
export function randomNickname(rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length) % list.length];
  return `${pick(NICK_WORDS.adj)} ${pick(NICK_WORDS.animal)}`;
}

export function calcPrice(menuId, sizeId) {
  const menu = findMenu(menuId);
  const size = findSize(sizeId);
  if (!menu || !size) return null;
  return menu.price + size.extra;
}

/** 주문 입력 검사. 통과하면 저장할 모양으로 정리해 돌려준다. */
export function validateOrder(input) {
  const src = input && typeof input === 'object' ? input : {};
  const name = validateName(src.name);
  if (!name.ok) return name;
  if (!findMenu(src.menuId)) return { ok: false, error: ERRORS.menu };
  if (!findSize(src.size)) return { ok: false, error: ERRORS.size };
  return {
    ok: true,
    value: {
      name: name.value,
      menuId: src.menuId,
      size: src.size,
      price: calcPrice(src.menuId, src.size),
    },
  };
}

/** 다른 사람 이름 가운데를 가린다. test3 → te*t3, test10 → te**10 */
export function maskName(name) {
  const chars = [...String(name ?? '')];
  const n = chars.length;
  if (n === 0) return '';
  if (n === 1) return '*';
  if (n === 2) return `${chars[0]}*`;
  const hide = Math.ceil(n / 5);
  const start = Math.floor((n - hide) / 2);
  return chars.map((c, i) => (i >= start && i < start + hide ? '*' : c)).join('');
}

export function formatWon(amount) {
  return `${Number(amount).toLocaleString('ko-KR')}원`;
}

export function formatTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul',
  }).format(d);
}

/** 주문판 한 줄에 필요한 글자를 만든다. */
export function toDisplayOrder(order) {
  const menu = findMenu(order.menuId);
  const size = findSize(order.size);
  return {
    id: order.id,
    name: order.name,
    mine: Boolean(order.mine),
    menuName: menu ? menu.name : '알 수 없는 메뉴',
    tone: menu ? menu.tone : '#777',
    sizeLabel: size ? size.label : '',
    priceText: formatWon(order.price ?? calcPrice(order.menuId, order.size) ?? 0),
    timeText: formatTime(order.createdAt),
  };
}

/** 최근 주문을 위에서부터 limit개만. */
export function newestFirst(orders, limit = LIMITS.listMax) {
  return [...orders]
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || (b.id > a.id ? 1 : -1))
    .slice(0, limit);
}
