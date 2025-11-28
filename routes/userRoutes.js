const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// Protect all user routes
router.use(verifyToken);
// Example: Only allow admins to manage users
router.use(allowRole('head')); 

router.get('/', userController.getAllUsers);
router.get('/:id', userController.getUserById);
router.put('/:id', userController.updateUser);
router.delete('/:id', userController.deleteUser);

module.exports = router;
