import { Router } from 'express';
import {
  createProject,
  deleteProject,
  getProjectById,
  listProjects,
  updateProject,
} from '../controllers/projectController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/roleMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listProjects);
router.post('/', requireRoles('ADMIN'), createProject);
router.get('/:id', getProjectById);
router.patch('/:id', requireRoles('ADMIN'), updateProject);
router.delete('/:id', requireRoles('ADMIN'), deleteProject);

export default router;
