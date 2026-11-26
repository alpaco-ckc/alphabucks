// 4단계: 로그인한 사람만 주문. 다른 사람 이름은 가린다.
import { createOrdersHandler } from '../_lib/orders-handler.js';
import { orderRepoFor, currentUser } from '../_lib/wiring.js';

export default createOrdersHandler({
  stage: 4,
  getRepo: () => orderRepoFor(4),
  getUser: currentUser,
  requireLogin: true,
});
