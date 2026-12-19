const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const {
  getGoals,
  postGoal,
  putGoal,
  removeGoal,
} = require('../controllers/savingsGoalController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getGoals);
router.post('/', postGoal);
router.put('/:id', validateUuidParams('id'), putGoal);
router.patch('/:id', validateUuidParams('id'), putGoal);
router.delete('/:id', validateUuidParams('id'), removeGoal);

module.exports = router;
