const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { getProgress, patchProgress } = require('../controllers/onboardingController');

const router = express.Router();

router.use(requireAuth);
router.get('/progress', getProgress);
router.patch('/progress', patchProgress);

module.exports = router;
