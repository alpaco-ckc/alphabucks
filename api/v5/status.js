import { createStatusHandler } from '../_lib/status-handler.js';
import { orderRepoFor, currentUser } from '../_lib/wiring.js';

export default createStatusHandler({ stage: 5, getRepo: () => orderRepoFor(5), getUser: currentUser });
