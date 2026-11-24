import { Router } from 'express';
import { register, login, logout, me, updateProfileHandler } from '../controllers/authController.js';
import { requireAuth, validateOriginCsrf } from '../middleware/authMiddleware.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/register', validateOriginCsrf, register);
router.post('/login', validateOriginCsrf, loginRateLimiter, login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);
router.patch('/profile', requireAuth, validateOriginCsrf, updateProfileHandler);

export default router;
