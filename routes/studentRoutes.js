const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// --- WEB PAGE ROUTES ---
router.get('/dashboard', verifyToken, allowRole('student'), studentController.getDashboard);
router.get('/exams', verifyToken, allowRole('student'), studentController.getExamsPage);
router.get('/scores', verifyToken, allowRole('student'), studentController.getScoresPage);
router.get('/scores/:exam_id', verifyToken, allowRole('student'), studentController.getExamResult);
router.get('/exams/:exam_id', verifyToken, allowRole('student'), studentController.getExamTakingPage);
router.post('/exams/:exam_id/submit', verifyToken, allowRole('student'), studentController.submitExam);

// Profile routes
router.get('/profile', verifyToken, allowRole('student'), studentController.getProfilePage);
router.post('/profile', verifyToken, allowRole('student'), studentController.updateProfile);
router.post('/profile/password', verifyToken, allowRole('student'), studentController.changePassword);

// --- API ROUTES (Admin only) ---
router.get('/', verifyToken, allowRole('head'), studentController.getAllStudents);
router.post('/', verifyToken, allowRole('head'), studentController.createStudent);
router.get('/:id', verifyToken, allowRole('head'), studentController.getStudentById);
router.put('/:id', verifyToken, allowRole('head'), studentController.updateStudent);
router.delete('/:id', verifyToken, allowRole('head'), studentController.deleteStudent);

module.exports = router;
