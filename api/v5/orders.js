import { createOrdersHandler } from '../_lib/orders-handler.js';
import { orderRepoFor, currentUser } from '../_lib/wiring.js';

export default createOrdersHandler({ stage: 5, getRepo: () => orderRepoFor(5), getUser: currentUser });
