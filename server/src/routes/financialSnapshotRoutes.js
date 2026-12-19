const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { getSnapshot, postSnapshot, patchSnapshot } = require('../controllers/financialSnapshotController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getSnapshot);
router.post('/', postSnapshot);
router.patch('/', patchSnapshot);

module.exports = router;
