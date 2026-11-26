// 4단계: 로그인 추가. 저장소 = /api/v4, 로그인 = /api/v4/login·logout·me
import { mountStagePage } from '../ui/page.js';
import { createApiStore, createAuthApi } from '../stores/api.js';

mountStagePage({ stage: 4, store: createApiStore('/api/v4'), auth: createAuthApi('/api/v4') });
