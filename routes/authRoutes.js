const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const verifyToken = require('../middleware/auth');

// --- WEB PAGE ROUTES (from previous steps) ---
router.get('/login', authController.getLoginPage);
router.post('/login', authController.webLogin); // For web form login
router.post('/logout', authController.logoutUser);
router.get('/logout', authController.logoutUser);


// --- API ROUTES ---
// These are mounted under the /auth prefix in app.js
router.post('/register', authController.register);
router.post('/api-login', authController.apiLogin); // For API client login
router.get('/verify', verifyToken, authController.verify);


module.exports = router;
