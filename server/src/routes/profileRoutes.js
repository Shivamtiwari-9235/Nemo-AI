const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { fetchProfile, patchProfile } = require('../controllers/profileController');

const router = express.Router();

router.use(requireAuth);
router.get('/', fetchProfile);
router.patch('/', patchProfile);

module.exports = router;
