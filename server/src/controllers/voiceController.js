const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { transcribeAudio } = require('../services/voiceService');

const postTranscription = asyncHandler(async (req, res) => {
  const result = await transcribeAudio(req.file);
  return sendSuccess(res, result);
});

module.exports = { postTranscription };
