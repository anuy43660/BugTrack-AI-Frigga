import { Router } from 'express';
import { createComment, listComments } from '../controllers/commentController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/bugs/:id/comments', authenticate, listComments);
router.post('/bugs/:id/comments', authenticate, createComment);

export default router;
