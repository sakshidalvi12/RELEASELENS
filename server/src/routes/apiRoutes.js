import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { environmentController } from '../controllers/environmentController.js';
import { snapshotController } from '../controllers/snapshotController.js';
import { comparisonController } from '../controllers/comparisonController.js';
import { deploymentController } from '../controllers/deploymentController.js';
import { dashboardController } from '../controllers/dashboardController.js';
import { reportController } from '../controllers/reportController.js';
import { pingDatabase } from '../config/database.js';
import { isDatabaseAvailable } from '../config/database.js';

const router = express.Router();

const health = (req, res) => {
  res.json({
    data: {
      status: 'ok',
      service: 'releaselens-api',
      time: new Date().toISOString()
    }
  });
};

const databaseHealth = async (req, res) => {
  if (!isDatabaseAvailable()) {
    return res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database is not reachable. Check that the local MongoDB service is running.'
      }
    });
  }
  try {
    await pingDatabase();
    return res.json({ data: { status: 'ok', database: 'reachable', time: new Date().toISOString() } });
  } catch {
    return res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database ping failed. Check that the local MongoDB service is running.'
      }
    });
  }
};

router.get('/health', health);
router.get('/health/database', databaseHealth);

router.use(requireAuth);

router.post('/environments', environmentController.createEnvironment);
router.get('/environments/detail/:id', environmentController.getEnvironmentDetail);
router.get('/environments/:projectId', environmentController.listEnvironmentsForProject);
router.put('/environments/:id', environmentController.updateEnvironment);
router.delete('/environments/:id', environmentController.deleteEnvironment);

router.post('/snapshots', snapshotController.createSnapshot);
router.get('/snapshots/detail/:id', snapshotController.getSnapshotDetail);
router.get('/snapshots/:environmentId', snapshotController.listSnapshots);
router.delete('/snapshots/:id', snapshotController.deleteSnapshot);

router.post('/comparisons', comparisonController.createComparison);
router.get('/comparisons/:id', comparisonController.getComparison);

router.get('/drift/:projectId', comparisonController.listDriftForProject);
router.get('/drift/report/:id', comparisonController.getDriftReport);

router.post('/deployments', deploymentController.createDeployment);
router.get('/deployments/detail/:id', deploymentController.getDeploymentDetail);
router.get('/deployments/:projectId', deploymentController.listDeployments);
router.put('/deployments/:id', deploymentController.updateDeployment);
router.post('/deployments/rollback/preview', deploymentController.previewRollback);
router.post('/deployments/rollback', deploymentController.createRollbackSnapshot);

router.get('/dashboard/overview', dashboardController.overview);
router.get('/dashboard/activity', dashboardController.activity);
router.get('/dashboard/analytics', dashboardController.analytics);

router.get('/reports/:projectId', reportController.listReports);
router.get('/reports/detail/:id', reportController.getReportDetail);

export default router;
