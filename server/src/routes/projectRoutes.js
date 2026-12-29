import express from 'express';
import { projectController } from '../controllers/projectController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);

router.post('/', projectController.createProject);
router.get('/', projectController.listProjects);
router.get('/:id', projectController.getProject);
router.put('/:id', projectController.updateProject);
router.put('/:id/policy', projectController.updatePolicy);
router.delete('/:id', projectController.deleteProject);

export default router;
