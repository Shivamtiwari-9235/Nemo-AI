const express = require('express');
const multer = require('multer');
const AppError = require('../utils/AppError');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateUuidParams } = require('../middleware/validateRequest');
const {
  getStatements,
  getStatementById,
  postStatement,
  patchStatementReview,
  postStatementConfirmation,
  deleteStatement,
} = require('../controllers/statementController');

const MAX_PDF_SIZE = 10 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_SIZE, files: 1 },
  fileFilter: (req, file, callback) => {
    if (file.mimetype !== 'application/pdf') {
      return callback(new AppError('Only PDF files are accepted', 400, 'PDF_TYPE_REQUIRED'));
    }
    return callback(null, true);
  },
});

function receiveSinglePdf(req, res, next) {
  upload.single('file')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('PDF exceeds the 10 MB upload limit', 413, 'PDF_TOO_LARGE'));
    }
    if (error instanceof AppError) return next(error);
    return next(new AppError('Unable to receive PDF upload', 400, 'PDF_UPLOAD_ERROR'));
  });
}

const router = express.Router();

router.use(requireAuth);
router.get('/', getStatements);
router.post('/', receiveSinglePdf, postStatement);
router.get('/:id', validateUuidParams('id'), getStatementById);
router.patch('/:id/review', validateUuidParams('id'), patchStatementReview);
router.post('/:id/confirm', validateUuidParams('id'), postStatementConfirmation);
router.delete('/:id', validateUuidParams('id'), deleteStatement);

module.exports = router;
