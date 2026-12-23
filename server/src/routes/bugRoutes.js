import { Router } from 'express';
import {
  assignBug,
  createBug,
  deleteBug,
  getBugById,
  getBugScreenshot,
  getRelatedBugs,
  listBugs,
  updateBug,
  updateBugStatus,
} from '../controllers/bugController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/roleMiddleware.js';
import { uploadScreenshots } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listBugs);
router.post('/', requireRoles('TESTER', 'ADMIN'), uploadScreenshots, createBug);
router.get('/:id', getBugById);
router.patch('/:id', updateBug);
router.patch('/:id/status', updateBugStatus);
router.patch('/:id/assign', requireRoles('ADMIN'), assignBug);
router.delete('/:id', requireRoles('ADMIN'), deleteBug);
router.get('/:id/screenshots/:screenshotId', getBugScreenshot);
router.get('/:id/related', getRelatedBugs);

export default router;
