// 4단계 로그인 칸. 체험용 계정을 크게 적어 둔다.
import { h, icon, clear } from './dom.js';

export function createLoginPanel({ auth, onChange, account = 'test1', accountTitle = '체험용 계정: test1 ~ test10', memberText = ' 님으로 주문해요' }) {
  const el = h('div', { class: 'auth' });
  let user = null;

  function loggedOut() {
    const idInput = h('input', {
      id: 'login-id', name: 'id', class: 'input', autocomplete: 'username',
      autocapitalize: 'none', spellcheck: 'false', placeholder: account, required: true,
    });
    const pwInput = h('input', {
      id: 'login-pw', name: 'password', type: 'password', class: 'input',
      autocomplete: 'current-password', placeholder: account, required: true,
    });
    const error = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
    const button = h('button', { type: 'submit', class: 'btn btn-primary' }, '로그인');
    const form = h(
      'form',
      { class: 'login-form', novalidate: true },
      h('div', { class: 'demo-accounts' },
        h('p', { class: 'demo-title' }, accountTitle),
        h('p', { class: 'demo-sub' }, `비밀번호는 아이디와 같아요. 예: ${account} / ${account}`)),
      h('div', { class: 'login-fields' },
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'login-id' }, '아이디'), idInput),
        h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'login-pw' }, '비밀번호'), pwInput)),
      button,
      error,
    );
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!idInput.value.trim() || !pwInput.value) {
        error.textContent = '아이디와 비밀번호를 적어 주세요.';
        error.className = 'status is-error';
        return;
      }
      button.disabled = true;
      button.textContent = '확인 중…';
      try {
        set(await auth.login(idInput.value.trim(), pwInput.value));
      } catch (err) {
        error.textContent = err.message;
        error.className = 'status is-error';
        pwInput.select();
      } finally {
        button.disabled = false;
        button.textContent = '로그인';
      }
    });
    return form;
  }

  function loggedIn() {
    const out = h('button', { type: 'button', class: 'btn btn-quiet' }, icon('logout'), h('span', {}, '로그아웃'));
    out.addEventListener('click', async () => {
      out.disabled = true;
      try {
        await auth.logout();
      } finally {
        set(null);
      }
    });
    return h('div', { class: 'member' },
      h('span', { class: 'member-badge' }, icon('card', { size: 22 })),
      h('p', { class: 'member-text' }, h('strong', {}, user.name), memberText),
      out);
  }

  function set(next) {
    user = next;
    clear(el, user ? loggedIn() : loggedOut());
    onChange(user);
  }

  return {
    el,
    get user() {
      return user;
    },
    async start() {
      try {
        set(await auth.me());
      } catch {
        set(null);
      }
    },
  };
}
