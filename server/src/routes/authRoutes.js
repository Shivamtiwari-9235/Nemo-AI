const express = require('express');
const { requireAuth } = require('../middleware/authMiddleware');
const { signup, login, logout, getMe } = require('../controllers/authController');

const router = express.Router();

router.post('/signup', signup);
router.post('/login', login);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, getMe);

module.exports = router;
