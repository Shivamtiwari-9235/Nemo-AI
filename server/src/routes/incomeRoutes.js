const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const { getIncomes, postIncome, patchIncome, removeIncome } = require('../controllers/incomeController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getIncomes);
router.post('/', postIncome);
router.patch('/:id', validateUuidParams('id'), patchIncome);
router.delete('/:id', validateUuidParams('id'), removeIncome);

module.exports = router;
