const express = require('express');
const router = express.Router();
const instructorController = require('../../controllers/instructorController');
const verifyToken = require('../../middleware/auth');
const { allowRole } = require('../../middleware/roles');

router.use(verifyToken);
router.use(allowRole('head'));

router.get('/', instructorController.getAllInstructors);
router.get('/:id', instructorController.getInstructorById);
router.post('/', instructorController.createInstructor);
router.put('/:id', instructorController.updateInstructor);
router.delete('/:id', instructorController.deleteInstructor);

module.exports = router;
