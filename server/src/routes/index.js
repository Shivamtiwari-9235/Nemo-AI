const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const profileRoutes = require('./profileRoutes');
const incomeRoutes = require('./incomeRoutes');
const expenseEstimateRoutes = require('./expenseEstimateRoutes');
const financialSnapshotRoutes = require('./financialSnapshotRoutes');
const commitmentRoutes = require('./commitmentRoutes');
const onboardingRoutes = require('./onboardingRoutes');
const transactionRoutes = require('./transactionRoutes');
const budgetRoutes = require('./budgetRoutes');
const savingsGoalRoutes = require('./savingsGoalRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const statementRoutes = require('./statementRoutes');
const chatRoutes = require('./chatRoutes');
const voiceRoutes = require('./voiceRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/profile', profileRoutes);
router.use('/income', incomeRoutes);
router.use('/expenses', expenseEstimateRoutes);
router.use('/financial-snapshot', financialSnapshotRoutes);
router.use('/commitments', commitmentRoutes);
router.use('/onboarding', onboardingRoutes);
router.use('/transactions', transactionRoutes);
router.use('/budgets', budgetRoutes);
router.use('/goals', savingsGoalRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/statements', statementRoutes);
router.use('/chat', chatRoutes);
router.use('/voice', voiceRoutes);

module.exports = router;
