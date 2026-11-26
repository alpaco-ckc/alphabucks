import test from 'node:test';
import assert from 'node:assert/strict';
import { MENU, SIZES } from '../shared/menu.js';
import {
  validateName, validateOrder, calcPrice, maskName, formatWon, toDisplayOrder, newestFirst, ERRORS,
} from '../shared/order-core.js';

test('메뉴 6개, 잔 3개', () => {
  assert.equal(MENU.length, 6);
  assert.equal(SIZES.length, 3);
  assert.equal(new Set(MENU.map((m) => m.id)).size, 6);
});

test('이름: 1~12자만, 앞뒤 공백 정리', () => {
  assert.deepEqual(validateName('  민지  '), { ok: true, value: '민지' });
  assert.equal(validateName('가'.repeat(12)).ok, true);
  assert.equal(validateName('가'.repeat(13)).ok, false);
  assert.equal(validateName('   ').ok, false);
  assert.equal(validateName('').ok, false);
  assert.equal(validateName(42).ok, false);
  assert.equal(validateName('<b>x</b>').ok, false);
  assert.equal(validateName('a\u0000b').ok, false);
});

test('가격: 메뉴 + 잔 크기 추가금', () => {
  assert.equal(calcPrice('americano', 'S'), 4000);
  assert.equal(calcPrice('americano', 'M'), 4500);
  assert.equal(calcPrice('alpha-cream', 'L'), 6500);
  assert.equal(calcPrice('nope', 'M'), null);
  assert.equal(calcPrice('latte', 'XL'), null);
});

test('주문 검증: 통과하면 가격까지 정리', () => {
  const r = validateOrder({ name: '민지', menuId: 'latte', size: 'L', price: 1 });
  assert.deepEqual(r, { ok: true, value: { name: '민지', menuId: 'latte', size: 'L', price: 5500 } });
  assert.deepEqual(validateOrder({ name: '민지', menuId: 'beer', size: 'M' }), { ok: false, error: ERRORS.menu });
  assert.deepEqual(validateOrder({ name: '민지', menuId: 'latte', size: 'XL' }), { ok: false, error: ERRORS.size });
  assert.deepEqual(validateOrder(null), { ok: false, error: ERRORS.name });
});

test('이름 가리기', () => {
  assert.equal(maskName('test3'), 'te*t3');
  assert.equal(maskName('test10'), 'te**10');
  assert.equal(maskName('민지'), '민*');
  assert.equal(maskName('a'), '*');
  assert.equal(maskName(''), '');
});

test('표시용 정리', () => {
  assert.equal(formatWon(4500), '4,500원');
  const d = toDisplayOrder({ id: 1, name: 'a', menuId: 'latte', size: 'M', price: 5000, createdAt: '2026-01-01T00:00:00Z' });
  assert.equal(d.menuName, '카페 라테');
  assert.equal(d.sizeLabel, '보통 잔');
  assert.equal(d.priceText, '5,000원');
  assert.ok(d.timeText.includes('9'));
  assert.equal(toDisplayOrder({ menuId: 'x', size: 'x', price: 0 }).menuName, '알 수 없는 메뉴');
});

test('최근 주문 먼저, 개수 제한', () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ id: i, createdAt: new Date(1e12 + i * 1000).toISOString() }));
  const out = newestFirst(rows, 30);
  assert.equal(out.length, 30);
  assert.equal(out[0].id, 39);
});

test('randomNickname: 형용사 + 동물, 12자 이하, 검증 통과', async () => {
  const { randomNickname, validateName, charCount } = await import('../shared/order-core.js');
  for (const r of [0, 0.5, 0.999999]) {
    const nick = randomNickname(() => r);
    assert.match(nick, /^\S+ \S+$/);
    assert.ok(charCount(nick) <= 12);
    assert.equal(validateName(nick).ok, true);
  }
  assert.equal(randomNickname(() => 0), '용감한 알파카');
});
