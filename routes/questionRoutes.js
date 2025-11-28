const express = require('express');
const router = express.Router();
const questionController = require('../controllers/questionController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All question routes are protected
router.use(verifyToken);

// Creating questions is for instructors and admins
router.post('/', allowRole(['instructor', 'admin']), questionController.createQuestion);

// Getting questions can be done by any authenticated user
router.get('/exam/:exam_id', questionController.getQuestionsByExam);
router.get('/:id', questionController.getQuestionById);

// Updating and deleting questions is for instructors and admins
router.put('/:id', allowRole(['instructor', 'admin']), questionController.updateQuestion);
router.delete('/:id', allowRole(['instructor', 'admin']), questionController.deleteQuestion);


module.exports = router;
