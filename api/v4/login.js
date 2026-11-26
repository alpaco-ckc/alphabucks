import { createLoginHandler } from '../_lib/auth-handlers.js';
import { userRepo, getSecret } from '../_lib/wiring.js';

export default createLoginHandler({ getUserRepo: () => userRepo(), getSecret });
