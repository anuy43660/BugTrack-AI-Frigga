import { Router } from 'express';
import { getMe, login, logout, register, updateMe } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);
router.post('/logout', authenticate, logout);

export default router;
