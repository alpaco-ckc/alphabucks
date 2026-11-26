// 2단계: 서버 함수 메모리에 저장.
import { createOrdersHandler } from '../_lib/orders-handler.js';
import { getSharedMemoryRepo } from '../_lib/repo-memory.js';

export default createOrdersHandler({
  stage: 2,
  getRepo: () => ({ repo: getSharedMemoryRepo('v2'), storage: 'memory' }),
});
