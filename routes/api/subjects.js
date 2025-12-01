const express = require('express');
const router = express.Router();
const subjectController = require('../../controllers/subjectController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.get('/', subjectController.getAllSubjects);
router.get('/:id', subjectController.getSubjectById);

// Protected subject creation for head/instructor
router.post('/', verifyToken, allowRole(['head','instructor']), subjectController.createSubject);

module.exports = router;
