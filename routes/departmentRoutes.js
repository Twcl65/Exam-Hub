const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/departmentController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All department routes are protected
router.use(verifyToken);

// GET is accessible to instructors and admins
router.get('/', allowRole(['head', 'instructor']), departmentController.getAllDepartments);

// POST is accessible only to admins
router.post('/', allowRole('head'), departmentController.createDepartment);

module.exports = router;
