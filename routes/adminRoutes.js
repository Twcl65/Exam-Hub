const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const authMiddleware = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All admin routes are protected and require 'admin' role
router.use(authMiddleware);
router.use(allowRole('head'));

router.get('/dashboard', adminController.getDashboard);
// Department Routes
router.get('/departments', adminController.listDepartments);
router.get('/departments/add', adminController.showAddDepartmentForm);
router.post('/departments/add', adminController.addDepartment);
router.get('/departments/edit/:id', adminController.showEditDepartmentForm);
router.post('/departments/edit/:id', adminController.editDepartment);
router.post('/departments/delete/:id', adminController.deleteDepartment);
// Subject Routes
router.get('/subjects', adminController.listSubjects);
router.get('/subjects/add', adminController.showAddSubjectForm);
router.post('/subjects/add', adminController.addSubject);
router.get('/subjects/edit/:id', adminController.showEditSubjectForm);
router.post('/subjects/edit/:id', adminController.editSubject);
router.post('/subjects/delete/:id', adminController.deleteSubject);
// Instructor Routes
router.get('/instructors', adminController.listInstructors);
router.get('/instructors/add', adminController.showAddInstructorForm);
router.post('/instructors/add', adminController.addInstructor);
router.get('/instructors/edit/:id', adminController.showEditInstructorForm);
router.post('/instructors/edit/:id', adminController.editInstructor);
router.post('/instructors/delete/:id', adminController.deleteInstructor);
router.post('/instructors/reset-password/:id', adminController.resetInstructorPassword);
router.get('/students', adminController.getStudents);
router.get('/results', adminController.getResultsPage);

module.exports = router;