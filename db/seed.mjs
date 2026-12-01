// 체험 계정 test1~test10과 barista INSERT 문을 출력한다. 비밀번호는 아이디와 같다.
// 실행: node db/seed.mjs > seed.sql  (DB에 직접 붙지 않고 SQL만 출력)
import { hashPassword } from '../api/_lib/password.js';
import { TEST_ACCOUNTS, BARISTA_ACCOUNT } from '../api/_lib/wiring.js';

const lines = ['-- alphabucks 체험 계정 (비밀번호 = 아이디)'];
for (const id of [...TEST_ACCOUNTS, BARISTA_ACCOUNT]) {
  const role = id === BARISTA_ACCOUNT ? 'barista' : 'customer';
  const hash = await hashPassword(id);
  lines.push(
    `insert into public.alphabucks_users (id, pw_hash, display_name, role) values ('${id}', '${hash}', '${id}', '${role}')`
    + ' on conflict (id) do update set pw_hash = excluded.pw_hash, display_name = excluded.display_name, role = excluded.role;',
  );
}
console.log(lines.join('\n'));
