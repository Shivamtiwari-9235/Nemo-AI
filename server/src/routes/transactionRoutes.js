const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const {
  getTransactions,
  getTransaction,
  postTransaction,
  putTransaction,
  removeTransaction,
} = require('../controllers/transactionController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getTransactions);
router.get('/:id', validateUuidParams('id'), getTransaction);
router.post('/', postTransaction);
router.put('/:id', validateUuidParams('id'), putTransaction);
router.patch('/:id', validateUuidParams('id'), putTransaction);
router.delete('/:id', validateUuidParams('id'), removeTransaction);

module.exports = router;
