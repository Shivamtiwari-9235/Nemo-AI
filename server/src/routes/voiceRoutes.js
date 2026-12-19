const express = require('express');
const multer = require('multer');
const AppError = require('../utils/AppError');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  MAX_AUDIO_SIZE,
  isSupportedAudioFile,
} = require('../services/voiceService');
const { postTranscription } = require('../controllers/voiceController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_SIZE, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!isSupportedAudioFile(file)) {
      return callback(new AppError(
        'Audio must be an m4a, mp3, wav, or webm file',
        415,
        'AUDIO_TYPE_UNSUPPORTED'
      ));
    }
    return callback(null, true);
  },
});

function receiveSingleAudio(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('Audio exceeds the 25 MB upload limit', 413, 'AUDIO_TOO_LARGE'));
    }
    if (error instanceof AppError) return next(error);
    return next(new AppError('Unable to receive audio upload', 400, 'AUDIO_UPLOAD_ERROR'));
  });
}

const router = express.Router();

router.use(requireAuth);
router.post('/transcribe', receiveSingleAudio, postTranscription);

module.exports = router;
