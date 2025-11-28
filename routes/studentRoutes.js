const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// --- WEB PAGE ROUTES ---
// These are protected and require a logged-in user with the 'student' role
router.get('/dashboard', verifyToken, allowRole('student'), studentController.getDashboard);
router.get('/exams', verifyToken, allowRole('student'), studentController.getExamsPage);
router.get('/scores', verifyToken, allowRole('student'), studentController.getScoresPage);
router.get('/exams/:exam_id', verifyToken, allowRole('student'), studentController.getExamTakingPage);


// --- API ROUTES ---
// These are protected and accessible only by admins for management purposes
router.get('/', verifyToken, allowRole('head'), studentController.getAllStudents);
router.post('/', verifyToken, allowRole('head'), studentController.createStudent);
router.get('/:id', verifyToken, allowRole('head'), studentController.getStudentById);
router.put('/:id', verifyToken, allowRole('head'), studentController.updateStudent);
router.delete('/:id', verifyToken, allowRole('head'), studentController.deleteStudent);

module.exports = router;
