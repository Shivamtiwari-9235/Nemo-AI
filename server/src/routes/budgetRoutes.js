const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const {
  getBudgets,
  postBudget,
  putBudget,
  removeBudget,
} = require('../controllers/budgetController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getBudgets);
router.post('/', postBudget);
router.put('/:id', validateUuidParams('id'), putBudget);
router.patch('/:id', validateUuidParams('id'), putBudget);
router.delete('/:id', validateUuidParams('id'), removeBudget);

module.exports = router;
