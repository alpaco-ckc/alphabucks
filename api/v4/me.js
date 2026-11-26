import { createMeHandler } from '../_lib/auth-handlers.js';
import { getSecret } from '../_lib/wiring.js';

export default createMeHandler({ getSecret });
