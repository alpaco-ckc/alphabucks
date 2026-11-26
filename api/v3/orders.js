// 3단계: Supabase 표 alphabucks_orders에 저장.
import { createOrdersHandler } from '../_lib/orders-handler.js';
import { orderRepoFor } from '../_lib/wiring.js';

export default createOrdersHandler({
  stage: 3,
  getRepo: () => orderRepoFor(3),
});
