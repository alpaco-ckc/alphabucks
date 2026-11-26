// 1단계: 프론트엔드만. 저장소 = 브라우저 메모리
import { mountStagePage } from '../ui/page.js';
import { createMemoryStore } from '../stores/memory.js';

mountStagePage({ stage: 1, store: createMemoryStore() });
