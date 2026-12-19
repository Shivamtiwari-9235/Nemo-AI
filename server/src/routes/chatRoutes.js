const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams, validateJsonBody } = require('../middleware/validateRequest');
const {
  getConversations,
  getConversationById,
  postMessage,
  removeConversation,
} = require('../controllers/chatController');

const router = express.Router();

router.use(requireAuth);
router.get('/conversations', getConversations);
router.get('/conversations/:id', validateUuidParams('id'), getConversationById);
router.post('/messages', validateJsonBody(['message']), postMessage);
router.delete('/conversations/:id', validateUuidParams('id'), removeConversation);

module.exports = router;
