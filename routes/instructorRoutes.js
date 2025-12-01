const express = require('express');
const router = express.Router();
const instructorController = require('../controllers/instructorController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');
const multer = require('multer');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// --- WEB PAGE ROUTES ---
router.get('/dashboard', verifyToken, allowRole('instructor'), instructorController.getDashboard);
router.get('/questions', verifyToken, allowRole('instructor'), instructorController.getQuestionsPage);
router.get('/exams', verifyToken, allowRole('instructor'), instructorController.getExamsPage);

router.get('/exams/add', verifyToken, allowRole('instructor'), instructorController.showAddExamForm);
router.post('/exams/add', verifyToken, allowRole('instructor'), instructorController.addExam);
router.get('/exams/edit/:id', verifyToken, allowRole('instructor'), instructorController.showEditExamForm);
router.post('/exams/edit/:id', verifyToken, allowRole('instructor'), instructorController.editExam);
router.post('/exams/delete/:id', verifyToken, allowRole('instructor'), instructorController.deleteExam);
router.post('/exams/:id/status', verifyToken, allowRole('instructor'), instructorController.updateExamStatus);

router.get('/questions/add', verifyToken, allowRole('instructor'), instructorController.showAddQuestionForm);
router.post('/questions/add', verifyToken, allowRole('instructor'), instructorController.addQuestion);
router.get('/questions/import', verifyToken, allowRole('instructor'), instructorController.showImportForm);
router.post('/questions/import', verifyToken, allowRole('instructor'), upload.single('questions_file'), instructorController.importQuestions);
router.get('/questions/edit/:id', verifyToken, allowRole('instructor'), instructorController.showEditQuestionForm);
router.post('/questions/edit/:id', verifyToken, allowRole('instructor'), instructorController.editQuestion);
router.post('/questions/delete/:id', verifyToken, allowRole('instructor'), instructorController.deleteQuestion);

router.get('/results', verifyToken, allowRole('instructor'), instructorController.getResultsPage);
router.get('/activity', verifyToken, allowRole('instructor'), instructorController.getActivityPage);
router.get('/profile', verifyToken, allowRole('instructor'), instructorController.getProfilePage);
router.post('/profile', verifyToken, allowRole('instructor'), instructorController.updateProfile);
router.post('/profile/password', verifyToken, allowRole('instructor'), instructorController.changePassword);


// --- API ROUTES ---
// Accessible only by admins for management
router.get('/', verifyToken, allowRole('head'), instructorController.getAllInstructors);
router.post('/', verifyToken, allowRole('head'), instructorController.createInstructor);
router.get('/:id', verifyToken, allowRole('head'), instructorController.getInstructorById);
router.put('/:id', verifyToken, allowRole('head'), instructorController.updateInstructor);
router.delete('/:id', verifyToken, allowRole('head'), instructorController.deleteInstructor);

module.exports = router;
