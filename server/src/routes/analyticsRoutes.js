import { Router } from 'express';
import {
  getBugAnalytics,
  getDashboardAnalytics,
  getDeveloperAnalytics,
} from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/dashboard', getDashboardAnalytics);
router.get('/bugs', getBugAnalytics);
router.get('/developers', getDeveloperAnalytics);

export default router;
