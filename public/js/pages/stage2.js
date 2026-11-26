// 2단계: 백엔드 추가. 저장소 = /api/v2 (서버 함수 메모리)
import { mountStagePage } from '../ui/page.js';
import { createApiStore } from '../stores/api.js';

mountStagePage({ stage: 2, store: createApiStore('/api/v2') });
