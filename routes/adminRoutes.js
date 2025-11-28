const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const verifyToken = require('../middleware/auth');
const { allowRole } = require('../middleware/roles');

// All admin routes are protected and require 'admin' role
// We apply middleware to each route individually

router.get('/dashboard', verifyToken, allowRole('head'), adminController.getDashboard);
// Department Routes
router.get('/departments', verifyToken, allowRole('head'), adminController.listDepartments);
router.get('/departments/add', verifyToken, allowRole('head'), adminController.showAddDepartmentForm);
router.post('/departments/add', verifyToken, allowRole('head'), adminController.addDepartment);
router.get('/departments/edit/:id', verifyToken, allowRole('head'), adminController.showEditDepartmentForm);
router.post('/departments/edit/:id', verifyToken, allowRole('head'), adminController.editDepartment);
router.post('/departments/delete/:id', verifyToken, allowRole('head'), adminController.deleteDepartment);
// Subject Routes
router.get('/subjects', verifyToken, allowRole('head'), adminController.listSubjects);
router.get('/subjects/add', verifyToken, allowRole('head'), adminController.showAddSubjectForm);
router.post('/subjects/add', verifyToken, allowRole('head'), adminController.addSubject);
router.get('/subjects/edit/:id', verifyToken, allowRole('head'), adminController.showEditSubjectForm);
router.post('/subjects/edit/:id', verifyToken, allowRole('head'), adminController.editSubject);
router.post('/subjects/delete/:id', verifyToken, allowRole('head'), adminController.deleteSubject);
// Instructor Routes
router.get('/instructors', verifyToken, allowRole('head'), adminController.listInstructors);
router.get('/instructors/add', verifyToken, allowRole('head'), adminController.showAddInstructorForm);
router.post('/instructors/add', verifyToken, allowRole('head'), adminController.addInstructor);
router.get('/instructors/edit/:id', verifyToken, allowRole('head'), adminController.showEditInstructorForm);
router.post('/instructors/edit/:id', verifyToken, allowRole('head'), adminController.editInstructor);
router.post('/instructors/delete/:id', verifyToken, allowRole('head'), adminController.deleteInstructor);
router.post('/instructors/reset-password/:id', verifyToken, allowRole('head'), adminController.resetInstructorPassword);
// Student Routes
router.get('/students', verifyToken, allowRole('head'), adminController.listStudents);
router.get('/students/add', verifyToken, allowRole('head'), adminController.showAddStudentForm);
router.post('/students/add', verifyToken, allowRole('head'), adminController.addStudent);
router.get('/students/edit/:id', verifyToken, allowRole('head'), adminController.showEditStudentForm);
router.post('/students/edit/:id', verifyToken, allowRole('head'), adminController.editStudent);
router.post('/students/delete/:id', verifyToken, allowRole('head'), adminController.deleteStudent);
router.post('/students/reset-password/:id', verifyToken, allowRole('head'), adminController.resetStudentPassword);
// Results Route
router.get('/results', verifyToken, allowRole('head'), adminController.getResultsPage);

module.exports = router;