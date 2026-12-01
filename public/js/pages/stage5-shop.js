import { mountStagePage } from '../ui/page.js';
import { createShopStore } from '../stores/stage5-shop.js';
import { createMyOrders } from '../ui/my-orders.js';

const store = createShopStore();
const mine = createMyOrders();
mountStagePage({
  stage: 5, store, pollMs: 5000, beforeWork: mine.el,
  onOrders: (orders) => mine.render(orders, store.takeCompleted(orders)),
});
