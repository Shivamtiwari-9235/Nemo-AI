const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const { getCommitments, postCommitment, patchCommitment, removeCommitment } = require('../controllers/commitmentController');

const router = express.Router();

router.use(requireAuth);
router.get('/', getCommitments);
router.post('/', postCommitment);
router.patch('/:id', validateUuidParams('id'), patchCommitment);
router.delete('/:id', validateUuidParams('id'), removeCommitment);

module.exports = router;
