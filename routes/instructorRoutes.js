const express = require('express');
const router = express.Router();
const instructorController = require('../controllers/instructorController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// --- WEB PAGE ROUTES ---
router.get('/dashboard', verifyToken, allowRole('instructor'), instructorController.getDashboard);
router.get('/questions', verifyToken, allowRole('instructor'), instructorController.getQuestionsPage);
router.get('/exams', verifyToken, allowRole('instructor'), instructorController.getExamsPage);
router.get('/results', verifyToken, allowRole('instructor'), instructorController.getResultsPage);


// --- API ROUTES ---
// Accessible only by admins for management
router.get('/', verifyToken, allowRole('head'), instructorController.getAllInstructors);
router.post('/', verifyToken, allowRole('head'), instructorController.createInstructor);
router.get('/:id', verifyToken, allowRole('head'), instructorController.getInstructorById);
router.put('/:id', verifyToken, allowRole('head'), instructorController.updateInstructor);
router.delete('/:id', verifyToken, allowRole('head'), instructorController.deleteInstructor);

module.exports = router;
