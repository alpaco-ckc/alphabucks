// 주문 API 핸들러 공장. 저장소·사용자 확인을 밖에서 넣어 주므로 시험에서 가짜를 끼울 수 있다.
import { validateOrder, maskName } from '../../shared/order-core.js';
import { LIMITS } from '../../shared/menu.js';
import {
  MSG, sendJson, readJson, readInput, clientIp, createRateLimiter,
  makeCancelKey, hashCancelKey, safeEqualText, createFailBlocker,
} from './http.js';

/** 화면으로 내보낼 모양. 다른 사람의 user_id와 cancelKeyHash는 보내지 않는다. */
export function toPublicOrder(order, { viewer = null, maskOthers = false, stage } = {}) {
  const mine = stage !== 5 && Boolean(
    viewer && ((order.userId && order.userId === viewer.id) || (!order.userId && order.name === viewer.name)),
  );
  return {
    id: order.id,
    name: (stage === 5 ? viewer?.role !== 'barista' : maskOthers && !mine) ? maskName(order.name) : order.name,
    mine,
    menuId: order.menuId,
    size: order.size,
    price: order.price,
    createdAt: order.createdAt,
    ...(stage === 5 ? { status: order.status, statusAt: order.statusAt } : {}),
  };
}

function isResetRequest(input) {
  return (
    input.resetCode !== undefined ||
    input.code !== undefined ||
    input.all === true ||
    input.all === 'true' ||
    input.scope === 'all'
  );
}

/**
 * @param {object} o
 * @param {number} o.stage 2 | 3 | 4 | 5
 * @param {() => {repo: object, storage: 'memory'|'db'}} o.getRepo
 * @param {(req) => ({id, name}|null)} [o.getUser] 4단계: 로그인 사용자
 * @param {boolean} [o.requireLogin] 주문에 로그인이 필요한지
 * @param {object} [o.limiter] createRateLimiter 결과
 * @param {object} [o.resetBlocker] createFailBlocker 결과
 * @param {() => string|undefined} [o.getResetCode] 강사용 코드 읽기
 */
export function createOrdersHandler({
  stage,
  getRepo,
  getUser = () => null,
  requireLogin = false,
  limiter,
  resetBlocker,
  getResetCode = () => process.env.RESET_CODE,
}) {
  const gate = limiter ?? createRateLimiter({ max: LIMITS.postMax, windowMs: LIMITS.postWindowMs });
  const failGate = resetBlocker ?? createFailBlocker({ max: LIMITS.resetFailMax, windowMs: LIMITS.resetBlockMs });
  const maskOthers = requireLogin;

  async function handleDelete(req, res, { repo, storage, viewer }) {
    let input;
    try {
      input = await readInput(req);
    } catch {
      return sendJson(res, 400, { error: MSG.badJson });
    }

    if (isResetRequest(input)) {
      const expected = getResetCode();
      if (typeof expected !== 'string' || expected.length === 0) {
        return sendJson(res, 403, { error: MSG.noResetCode });
      }
      const ip = clientIp(req);
      if (failGate.isBlocked(ip)) {
        return sendJson(res, 429, { error: MSG.resetLocked });
      }
      const code = String(input.resetCode ?? input.code ?? '');
      if (!safeEqualText(code, expected)) {
        failGate.recordFail(ip);
        return sendJson(res, 403, { error: MSG.badResetCode });
      }
      failGate.clear(ip);
      await repo.clearStage(stage);
      return sendJson(res, 200, { ok: true, storage });
    }

    if (requireLogin) {
      if (!viewer) return sendJson(res, 401, { error: MSG.login });
      const id = Number(input.id);
      if (!Number.isInteger(id) || id <= 0) return sendJson(res, 400, { error: MSG.badDelete });
      const deleted = await repo.delete({ id, stage, userId: viewer.id, name: viewer.name });
      if (!deleted) return sendJson(res, 403, { error: MSG.forbiddenDelete });
      return sendJson(res, 200, { ok: true, id, storage });
    }

    const id = Number(input.id);
    if (!Number.isInteger(id) || id <= 0) return sendJson(res, 400, { error: MSG.badDelete });
    const rawKey = input.key ?? input.cancelKey;
    if (typeof rawKey !== 'string' || rawKey.length === 0) {
      return sendJson(res, 403, { error: MSG.forbiddenDelete });
    }
    const cancelKeyHash = hashCancelKey(rawKey);
    const deleted = await repo.delete({ id, stage, cancelKeyHash });
    if (!deleted) return sendJson(res, 403, { error: MSG.forbiddenDelete });
    return sendJson(res, 200, { ok: true, id, storage });
  }

  return async function ordersHandler(req, res) {
    try {
      const { repo, storage } = getRepo();
      const viewer = getUser(req);

      if (req.method === 'GET') {
        const rows = await repo.list({ stage, limit: stage === 5 ? LIMITS.dbKeep : LIMITS.listMax });
        const orders = rows.map((o) => toPublicOrder(o, { viewer, maskOthers, stage }));
        return sendJson(res, 200, { orders, storage });
      }

      if (req.method === 'DELETE') {
        return await handleDelete(req, res, { repo, storage, viewer });
      }

      if (req.method !== 'POST') {
        return sendJson(res, 405, { error: MSG.method }, { Allow: 'GET, POST, DELETE' });
      }

      let body;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { error: MSG.badJson });
      }

      // 수업 시연: '서버 다시 켜기'. 서버 메모리에 있던 주문은 지워지고, DB에 있는 주문은 그대로 남는다.
      if (body && typeof body === 'object' && body.restart === true) {
        if (!gate.allow(clientIp(req))) return sendJson(res, 429, { error: MSG.tooMany });
        if (storage === 'memory') {
          await repo.clearStage(stage);
          return sendJson(res, 200, { ok: true, restarted: true, cleared: true, kept: 0, storage });
        }
        const kept = (await repo.list({ stage, limit: LIMITS.listMax })).length;
        return sendJson(res, 200, { ok: true, restarted: true, cleared: false, kept, storage });
      }

      if (requireLogin && !viewer) return sendJson(res, 401, { error: MSG.login });
      if (!gate.allow(clientIp(req))) return sendJson(res, 429, { error: MSG.tooMany });
      const input = { ...(body && typeof body === 'object' ? body : {}) };
      if (requireLogin) input.name = viewer.name; // 로그인 단계는 계정 이름으로 주문

      const checked = validateOrder(input);
      if (!checked.ok) return sendJson(res, 400, { error: checked.error });

      const cancelKey = requireLogin ? null : makeCancelKey();
      const cancelKeyHash = cancelKey ? hashCancelKey(cancelKey) : null;
      const saved = await repo.add({
        ...checked.value,
        stage,
        userId: stage === 5 ? null : viewer?.id ?? null,
        cancelKeyHash,
      });
      try {
        await repo.prune?.(LIMITS.dbKeep);
      } catch (err) {
        console.error('prune failed:', err.message);
      }
      const order = toPublicOrder(saved, { viewer, maskOthers, stage });
      return sendJson(res, 201, cancelKey ? { order, cancelKey, storage } : { order, storage });
    } catch (err) {
      console.error(`orders v${stage} failed:`, err?.message);
      return sendJson(res, 500, { error: MSG.server });
    }
  };
}
