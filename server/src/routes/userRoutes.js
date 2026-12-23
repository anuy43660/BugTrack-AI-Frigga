import { Router } from 'express';
import {
  createUserByAdmin,
  listUsers,
  updateUserByAdmin,
} from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireRoles } from '../middleware/roleMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listUsers);
router.post('/', requireRoles('ADMIN'), createUserByAdmin);
router.patch('/:id', requireRoles('ADMIN'), updateUserByAdmin);

export default router;
