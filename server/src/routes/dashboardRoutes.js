const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  fetchDashboard,
  fetchDashboardSummary,
  fetchDashboardBudgets,
  fetchDashboardGoals,
  fetchDashboardCommitments,
  fetchDashboardTrends,
} = require('../controllers/dashboardController');

const router = express.Router();

router.use(requireAuth);
router.get('/', fetchDashboard);
router.get('/summary', fetchDashboardSummary);
router.get('/budgets', fetchDashboardBudgets);
router.get('/goals', fetchDashboardGoals);
router.get('/commitments', fetchDashboardCommitments);
router.get('/trends', fetchDashboardTrends);

module.exports = router;
