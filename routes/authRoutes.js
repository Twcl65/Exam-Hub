const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const verifyToken = require('../middleware/auth');

// --- WEB PAGE ROUTES ---
// Logout routes (both GET and POST) - placed early to ensure they're accessible
router.post('/logout', authController.logoutUser);
router.get('/logout', authController.logoutUser);

router.get('/login', authController.getLoginPage);
router.get('/register', authController.getRegisterPage);
router.post('/login', authController.webLogin);
router.post('/register', authController.webRegister);

// --- API ROUTES ---
router.post('/api-register', authController.apiRegister);
router.post('/api-login', authController.apiLogin);
router.get('/verify', verifyToken, authController.verify);


router.post('/reset-password', authController.resetPassword);


module.exports = router;
