import { Router } from 'express';
import {
  analyzeBug,
  getAnalysisById,
  listBugAnalyses,
  listRecentAnalyses,
} from '../controllers/aiController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { aiRateLimiter } from '../middleware/rateLimitMiddleware.js';

const router = Router();

router.post('/bugs/:id/analyze', authenticate, aiRateLimiter, analyzeBug);
router.get('/bugs/:id/analyses', authenticate, listBugAnalyses);
router.get('/analyses', authenticate, listRecentAnalyses);
router.get('/analyses/:analysisId', authenticate, getAnalysisById);

export default router;
