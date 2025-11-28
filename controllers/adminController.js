const pool = require('../config/db');

const getDashboard = (req, res) => {
    res.render('admin/dashboard', {
        user: req.user,
        active: 'dashboard'
    });
};

// --- DEPARTMENT MANAGEMENT ---

const listDepartments = async (req, res) => {
    try {
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/departments', {
            active: 'departments',
            departments: departments
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not fetch departments.');
        res.redirect('/admin/dashboard');
    }
};

const showAddDepartmentForm = (req, res) => {
    res.render('admin/department_form', {
        active: 'departments',
        action: 'add',
        department: {}
    });
};

const addDepartment = async (req, res) => {
    const { department_name } = req.body;
    try {
        if (!department_name) {
            req.flash('error_msg', 'Department name is required.');
            return res.redirect('/admin/departments/add');
        }
        await pool.query('INSERT INTO departments (department_name) VALUES (?)', [department_name]);
        req.flash('success_msg', 'Department added successfully.');
        res.redirect('/admin/departments');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not add department. It may already exist.');
        res.redirect('/admin/departments');
    }
};

const showEditDepartmentForm = async (req, res) => {
    try {
        const { id } = req.params;
        const [departments] = await pool.query('SELECT * FROM departments WHERE department_id = ?', [id]);
        if (departments.length === 0) {
            req.flash('error_msg', 'Department not found.');
            return res.redirect('/admin/departments');
        }
        res.render('admin/department_form', {
            active: 'departments',
            action: 'edit',
            department: departments[0]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/departments');
    }
};

const editDepartment = async (req, res) => {
    const { id } = req.params;
    const { department_name } = req.body;
    try {
        if (!department_name) {
            req.flash('error_msg', 'Department name is required.');
            return res.redirect(`/admin/departments/edit/${id}`);
        }
        await pool.query('UPDATE departments SET department_name = ? WHERE department_id = ?', [department_name, id]);
        req.flash('success_msg', 'Department updated successfully.');
        res.redirect('/admin/departments');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update department.');
        res.redirect('/admin/departments');
    }
};

const deleteDepartment = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('DELETE FROM departments WHERE department_id = ?', [id]);
        req.flash('success_msg', 'Department deleted successfully.');
        res.redirect('/admin/departments');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not delete department. It may be in use by an instructor.');
        res.redirect('/admin/departments');
    }
};


// --- SUBJECT MANAGEMENT ---

const listSubjects = async (req, res) => {
    try {
        const query = `
            SELECT s.subject_id, s.subject_name, d.department_name 
            FROM subjects s
            LEFT JOIN departments d ON s.department_id = d.department_id
            ORDER BY s.subject_name
        `;
        const [subjects] = await pool.query(query);
        res.render('admin/subjects', {
            active: 'subjects',
            subjects: subjects
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not fetch subjects.');
        res.redirect('/admin/dashboard');
    }
};

const showAddSubjectForm = async (req, res) => {
    try {
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/subject_form', {
            active: 'subjects',
            action: 'add',
            subject: {},
            departments: departments
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/subjects');
    }
};

const addSubject = async (req, res) => {
    const { subject_name, department_id } = req.body;
    try {
        if (!subject_name || !department_id) {
            req.flash('error_msg', 'Subject name and department are required.');
            return res.redirect('/admin/subjects/add');
        }
        await pool.query('INSERT INTO subjects (subject_name, department_id) VALUES (?, ?)', [subject_name, department_id]);
        req.flash('success_msg', 'Subject added successfully.');
        res.redirect('/admin/subjects');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not add subject.');
        res.redirect('/admin/subjects');
    }
};

const showEditSubjectForm = async (req, res) => {
    try {
        const { id } = req.params;
        const [subjects] = await pool.query('SELECT * FROM subjects WHERE subject_id = ?', [id]);
        if (subjects.length === 0) {
            req.flash('error_msg', 'Subject not found.');
            return res.redirect('/admin/subjects');
        }
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/subject_form', {
            active: 'subjects',
            action: 'edit',
            subject: subjects[0],
            departments: departments
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/subjects');
    }
};

const editSubject = async (req, res) => {
    const { id } = req.params;
    const { subject_name, department_id } = req.body;
    try {
        if (!subject_name || !department_id) {
            req.flash('error_msg', 'Subject name and department are required.');
            return res.redirect(`/admin/subjects/edit/${id}`);
        }
        await pool.query('UPDATE subjects SET subject_name = ?, department_id = ? WHERE subject_id = ?', [subject_name, department_id, id]);
        req.flash('success_msg', 'Subject updated successfully.');
        res.redirect('/admin/subjects');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update subject.');
        res.redirect('/admin/subjects');
    }
};

const deleteSubject = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('DELETE FROM subjects WHERE subject_id = ?', [id]);
        req.flash('success_msg', 'Subject deleted successfully.');
        res.redirect('/admin/subjects');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not delete subject.');
        res.redirect('/admin/subjects');
    }
};

const bcrypt = require('bcrypt');

// ... (keep existing functions like getDashboard, department and subject management)

// --- INSTRUCTOR MANAGEMENT ---

const listInstructors = async (req, res) => {
    try {
        const query = `
            SELECT i.instructor_id, u.username, d.department_name, u.user_id
            FROM instructors i
            JOIN users u ON i.user_id = u.user_id
            LEFT JOIN departments d ON i.department_id = d.department_id
            ORDER BY u.username
        `;
        const [instructors] = await pool.query(query);
        res.render('admin/instructors', {
            active: 'instructors',
            instructors: instructors
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not fetch instructors.');
        res.redirect('/admin/dashboard');
    }
};

const showAddInstructorForm = async (req, res) => {
    try {
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/instructor_form', {
            active: 'instructors',
            action: 'add',
            instructor: {},
            departments: departments
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/instructors');
    }
};

const addInstructor = async (req, res) => {
    const { username, password, department_id } = req.body;
    if (!username || !password || !department_id) {
        req.flash('error_msg', 'Username, password, and department are required.');
        return res.redirect('/admin/instructors/add');
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const hashedPassword = await bcrypt.hash(password, 10);
        const [userResult] = await connection.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, hashedPassword, 'instructor']
        );
        const newUserId = userResult.insertId;

        await connection.query(
            'INSERT INTO instructors (user_id, department_id) VALUES (?, ?)',
            [newUserId, department_id]
        );

        await connection.commit();
        req.flash('success_msg', 'Instructor added successfully.');
        res.redirect('/admin/instructors');

    } catch (error) {
        await connection.rollback();
        console.error(error);
        req.flash('error_msg', 'Could not add instructor. Username may already exist.');
        res.redirect('/admin/instructors');
    } finally {
        connection.release();
    }
};

const showEditInstructorForm = async (req, res) => {
    try {
        const { id } = req.params; // this is instructor_id
        const query = `
            SELECT i.instructor_id, i.department_id, u.username, u.user_id
            FROM instructors i
            JOIN users u ON i.user_id = u.user_id
            WHERE i.instructor_id = ?
        `;
        const [instructors] = await pool.query(query, [id]);
        if (instructors.length === 0) {
            req.flash('error_msg', 'Instructor not found.');
            return res.redirect('/admin/instructors');
        }
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/instructor_form', {
            active: 'instructors',
            action: 'edit',
            instructor: instructors[0],
            departments: departments
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/instructors');
    }
};

const editInstructor = async (req, res) => {
    const { id } = req.params; // instructor_id
    const { username, department_id } = req.body;
    const { user_id } = req.body; // Hidden input in form
    try {
        if (!username || !department_id) {
            req.flash('error_msg', 'Username and department are required.');
            return res.redirect(`/admin/instructors/edit/${id}`);
        }
        
        await pool.query('UPDATE users SET username = ? WHERE user_id = ?', [username, user_id]);
        await pool.query('UPDATE instructors SET department_id = ? WHERE instructor_id = ?', [department_id, id]);

        req.flash('success_msg', 'Instructor updated successfully.');
        res.redirect('/admin/instructors');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update instructor. Username may already be in use.');
        res.redirect('/admin/instructors');
    }
};

const deleteInstructor = async (req, res) => {
    try {
        const { id } = req.params; // instructor_id
        // Need to get user_id to delete the user. The CASCADE constraint will handle the instructor record.
        const [instructors] = await pool.query('SELECT user_id FROM instructors WHERE instructor_id = ?', [id]);
        if (instructors.length > 0) {
            const userId = instructors[0].user_id;
            await pool.query('DELETE FROM users WHERE user_id = ?', [userId]);
            req.flash('success_msg', 'Instructor deleted successfully.');
        } else {
            req.flash('error_msg', 'Instructor not found.');
        }
        res.redirect('/admin/instructors');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not delete instructor.');
        res.redirect('/admin/instructors');
    }
};

const resetInstructorPassword = async (req, res) => {
    try {
        const { id } = req.params; // user_id
        const newPassword = 'password123'; // Default reset password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        await pool.query('UPDATE users SET password = ? WHERE user_id = ?', [hashedPassword, id]);
        
        req.flash('success_msg', `Password reset successfully to: ${newPassword}`);
        res.redirect('/admin/instructors');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not reset password.');
        res.redirect('/admin/instructors');
    }
};

const getStudents = (req, res) => {
    res.render('admin/students', { // Assuming you will create this view
        user: req.user,
        active: 'students'
    });
};

const getResultsPage = async (req, res) => {
    try {
        const query = `
            SELECT 
                u.username AS student_name,
                es.title AS exam_title,
                er.score,
                er.student_id,
                er.exam_id
            FROM exam_results er
            JOIN students s ON er.student_id = s.student_id
            JOIN users u ON s.user_id = u.user_id
            JOIN exam_sets es ON er.exam_id = es.exam_id
            ORDER BY u.username, es.title;
        `;
        const [results] = await pool.query(query);

        res.render('admin/results', {
            user: req.user,
            active: 'results',
            results: results
        });
    } catch (error) {
        console.error(error);
        res.status(500).send('Server Error');
    }
};

module.exports = {
    getDashboard,
    listDepartments,
    showAddDepartmentForm,
    addDepartment,
    showEditDepartmentForm,
    editDepartment,
    deleteDepartment,
    listSubjects,
    showAddSubjectForm,
    addSubject,
    showEditSubjectForm,
    editSubject,
    deleteSubject,
    getInstructors,
    getStudents,
    getResultsPage
};