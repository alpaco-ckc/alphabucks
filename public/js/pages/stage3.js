// 3단계: DB 추가. 저장소 = /api/v3 (Supabase)
import { mountStagePage } from '../ui/page.js';
import { createApiStore } from '../stores/api.js';

mountStagePage({ stage: 3, store: createApiStore('/api/v3') });
