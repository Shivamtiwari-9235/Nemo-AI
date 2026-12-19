const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  listConversations,
  getConversation,
  sendChatMessage,
  deleteConversation,
} = require('../services/chatService');

const getConversations = asyncHandler(async (req, res) => {
  const conversations = await listConversations(req.user.id);
  return sendSuccess(res, conversations);
});

const getConversationById = asyncHandler(async (req, res) => {
  const result = await getConversation(req.user.id, req.params.id);
  return sendSuccess(res, result);
});

const postMessage = asyncHandler(async (req, res) => {
  const result = await sendChatMessage(req.user.id, req.body, req.supabase);
  return sendSuccess(res, result);
});

const removeConversation = asyncHandler(async (req, res) => {
  const result = await deleteConversation(req.user.id, req.params.id);
  return sendSuccess(res, result);
});

module.exports = {
  getConversations,
  getConversationById,
  postMessage,
  removeConversation,
};
