const express = require('express');
const router = express.Router();
const departmentController = require('../../controllers/departmentController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.use(verifyToken);
router.use(allowRole(['head', 'instructor']));

router.get('/', departmentController.getAllDepartments);
router.post('/', allowRole('head'), departmentController.createDepartment);

module.exports = router;
