import { Router } from 'express';
import { register, login, logout, me } from '../controllers/authController.js';
import { requireAuth, validateOriginCsrf } from '../middleware/authMiddleware.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/register', validateOriginCsrf, register);
router.post('/login', validateOriginCsrf, loginRateLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);

export default router;
