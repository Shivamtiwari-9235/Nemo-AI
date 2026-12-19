const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const { getEstimates, postEstimate, patchEstimate, removeEstimate } = require('../controllers/expenseEstimateController');

const router = express.Router();

router.use(requireAuth);
router.get('/estimates', getEstimates);
router.post('/estimates', postEstimate);
router.patch('/estimates/:id', validateUuidParams('id'), patchEstimate);
router.delete('/estimates/:id', validateUuidParams('id'), removeEstimate);

module.exports = router;
