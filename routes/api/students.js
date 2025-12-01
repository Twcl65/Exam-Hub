const express = require('express');
const router = express.Router();
const studentController = require('../../controllers/studentController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

// API endpoints (admin head)
router.use(verifyToken);
router.use(allowRole('head'));

router.get('/', studentController.getAllStudents);
router.post('/', studentController.createStudent);
router.get('/:id', studentController.getStudentById);
router.put('/:id', studentController.updateStudent);
router.delete('/:id', studentController.deleteStudent);

module.exports = router;
