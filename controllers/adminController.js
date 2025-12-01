const pool = require('../config/db');
const bcrypt = require('bcrypt');

const DEFAULT_LIST_LIMIT = 10;
const MAX_LIST_LIMIT = 50;

const parseListParams = (query = {}) => {
    const limitInput = parseInt(query.limit, 10);
    const pageInput = parseInt(query.page, 10);
    const limit = Math.min(Math.max(!isNaN(limitInput) ? limitInput : DEFAULT_LIST_LIMIT, 5), MAX_LIST_LIMIT);
    const page = Math.max(!isNaN(pageInput) ? pageInput : 1, 1);
    const offset = (page - 1) * limit;
    const search = query.q ? query.q.trim() : '';

    return { search, page, limit, offset };
};

const buildPaginationMeta = (total, page, limit) => {
    const totalPages = Math.max(Math.ceil(total / limit), 1);
    return {
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        nextPage: page < totalPages ? page + 1 : page,
        prevPage: page > 1 ? page - 1 : page,
    };
};

const buildSearchFilter = (search, columns = []) => {
    if (!search || !columns.length) {
        return { clause: '', params: [] };
    }
    const likeValue = `%${search}%`;
    const clause = columns.map(col => `${col} LIKE ?`).join(' OR ');
    return {
        clause: `(${clause})`,
        params: Array(columns.length).fill(likeValue),
    };
};

const getDashboard = async (req, res) => {
    try {
        const [statsRows] = await pool.query(`
            SELECT
                (SELECT COUNT(*) FROM students) AS totalStudents,
                (SELECT COUNT(*) FROM instructors) AS totalInstructors,
                (SELECT COUNT(*) FROM departments) AS totalDepartments,
                (SELECT COUNT(*) FROM subjects) AS totalSubjects,
                (SELECT COUNT(*) FROM exam_sets) AS totalExams,
                (SELECT COUNT(*) FROM exam_sets WHERE status = 'published') AS publishedExams
        `);

        const stats = statsRows[0] || {};

        const [examStatusBreakdown] = await pool.query(`
            SELECT status, COUNT(*) AS count
            FROM exam_sets
            GROUP BY status
        `);

        const [recentExams] = await pool.query(`
            SELECT 
                es.exam_id,
                es.title,
                es.status,
                es.start_date,
                es.end_date,
                s.subject_name,
                u.username AS instructor_name
            FROM exam_sets es
            LEFT JOIN subjects s ON s.subject_id = es.subject_id
            LEFT JOIN instructors i ON i.instructor_id = es.instructor_id
            LEFT JOIN users u ON u.user_id = i.user_id
            ORDER BY es.exam_id DESC
            LIMIT 6
        `);

        const [topSubjects] = await pool.query(`
            SELECT 
                subjects.subject_name,
                COUNT(questions.question_id) AS question_count
            FROM subjects
            LEFT JOIN exam_sets ON exam_sets.subject_id = subjects.subject_id
            LEFT JOIN questions ON questions.exam_id = exam_sets.exam_id
            GROUP BY subjects.subject_id
            ORDER BY question_count DESC
            LIMIT 5
        `);

        res.render('admin/dashboard', {
            user: req.user,
            active: 'dashboard',
            stats,
            examStatusBreakdown,
            recentExams,
            topSubjects,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' }
            ]
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        req.flash('error_msg', 'Unable to load dashboard data right now.');
        res.render('admin/dashboard', {
            user: req.user,
            active: 'dashboard',
            stats: {},
            examStatusBreakdown: [],
            recentExams: [],
            topSubjects: [],
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' }
            ]
        });
    }
};

// --- DEPARTMENT MANAGEMENT ---

const listDepartments = async (req, res) => {
    const { search, page, limit, offset } = parseListParams(req.query);
    try {
        const filters = [];
        const params = [];
        if (search) {
            filters.push('department_name LIKE ?');
            params.push(`%${search}%`);
        }
        const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

        const [[countRow]] = await pool.query(
            `SELECT COUNT(*) AS total FROM departments ${whereClause}`,
            params
        );
        const [departments] = await pool.query(
            `SELECT * FROM departments ${whereClause} ORDER BY department_name LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );
        res.render('admin/departments', {
            user: req.user,
            active: 'departments',
            departments,
            search,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Departments' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not fetch departments.');
        res.redirect('/admin/dashboard');
    }
};

const showAddDepartmentForm = (req, res) => {
    res.render('admin/department_form', {
        user: req.user,
        active: 'departments',
        action: 'add',
        department: {},
        breadcrumbs: [
            { name: 'Dashboard', link: '/admin/dashboard' },
            { name: 'Departments', link: '/admin/departments' },
            { name: 'Add Department' }
        ]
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
            user: req.user,
            active: 'departments',
            action: 'edit',
            department: departments[0],
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Departments', link: '/admin/departments' },
                { name: 'Edit Department' }
            ]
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
    const { search, page, limit, offset } = parseListParams(req.query);
    try {
        const searchFilter = buildSearchFilter(search, ['s.subject_name', 'd.department_name']);
        const whereClause = searchFilter.clause ? `WHERE ${searchFilter.clause}` : '';

        const [[countRow]] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM subjects s
             LEFT JOIN departments d ON s.department_id = d.department_id
             ${whereClause}`,
            searchFilter.params
        );

        const [subjects] = await pool.query(
            `SELECT s.subject_id, s.subject_name, d.department_name 
             FROM subjects s
             LEFT JOIN departments d ON s.department_id = d.department_id
             ${whereClause}
             ORDER BY s.subject_name
             LIMIT ? OFFSET ?`,
            [...searchFilter.params, limit, offset]
        );
        res.render('admin/subjects', {
            user: req.user,
            active: 'subjects',
            subjects,
            search,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Subjects' }
            ]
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
            user: req.user,
            active: 'subjects',
            action: 'add',
            subject: {},
            departments: departments,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Subjects', link: '/admin/subjects' },
                { name: 'Add Subject' }
            ]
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
            user: req.user,
            active: 'subjects',
            action: 'edit',
            subject: subjects[0],
            departments: departments,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Subjects', link: '/admin/subjects' },
                { name: 'Edit Subject' }
            ]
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

// --- INSTRUCTOR MANAGEMENT ---

const listInstructors = async (req, res) => {
    const { search, page, limit, offset } = parseListParams(req.query);
    try {
        const searchFilter = buildSearchFilter(search, ['u.username', 'd.department_name']);
        const whereClause = searchFilter.clause ? `WHERE ${searchFilter.clause}` : '';

        const [[countRow]] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM instructors i
             JOIN users u ON i.user_id = u.user_id
             LEFT JOIN departments d ON i.department_id = d.department_id
             ${whereClause}`,
            searchFilter.params
        );

        const [instructors] = await pool.query(
            `SELECT i.instructor_id, u.username, d.department_name, u.user_id
             FROM instructors i
             JOIN users u ON i.user_id = u.user_id
             LEFT JOIN departments d ON i.department_id = d.department_id
             ${whereClause}
             ORDER BY u.username
             LIMIT ? OFFSET ?`,
            [...searchFilter.params, limit, offset]
        );
        res.render('admin/instructors', {
            user: req.user,
            active: 'instructors',
            instructors,
            search,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Instructors' }
            ]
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
            user: req.user,
            active: 'instructors',
            action: 'add',
            instructor: {},
            departments: departments,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Instructors', link: '/admin/instructors' },
                { name: 'Add Instructor' }
            ]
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
            user: req.user,
            active: 'instructors',
            action: 'edit',
            instructor: instructors[0],
            departments: departments,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Instructors', link: '/admin/instructors' },
                { name: 'Edit Instructor' }
            ]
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

// --- STUDENT MANAGEMENT ---

const listStudents = async (req, res) => {
    const { search, page, limit, offset } = parseListParams(req.query);
    try {
        const searchFilter = buildSearchFilter(search, ['u.username', 'd.department_name', 'CAST(s.year_level AS CHAR)', 's.student_id_number', 's.section']);
        const whereClause = searchFilter.clause ? `WHERE ${searchFilter.clause}` : '';

        const [[countRow]] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM students s
             JOIN users u ON s.user_id = u.user_id
             LEFT JOIN departments d ON s.department_id = d.department_id
             ${whereClause}`,
            searchFilter.params
        );

        const [students] = await pool.query(
            `SELECT s.student_id, u.username, d.department_name, s.year_level, s.section, u.user_id, s.student_id_number
             FROM students s
             JOIN users u ON s.user_id = u.user_id
             LEFT JOIN departments d ON s.department_id = d.department_id
             ${whereClause}
             ORDER BY u.username
             LIMIT ? OFFSET ?`,
            [...searchFilter.params, limit, offset]
        );
        res.render('admin/students', {
            user: req.user,
            active: 'students',
            students,
            search,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Students' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not fetch students.');
        res.redirect('/admin/dashboard');
    }
};

const showAddStudentForm = async (req, res) => {
    try {
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/student_form', {
            user: req.user,
            active: 'students',
            action: 'add',
            student: {},
            departments,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Students', link: '/admin/students' },
                { name: 'Add Student' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/students');
    }
};

const addStudent = async (req, res) => {
    const { username, password, student_id_number, department_id, year_level, section } = req.body;
    if (!username || !password || !student_id_number || !department_id || !year_level || !section) {
        req.flash('error_msg', 'All fields (Username, Password, Student ID, Department, Year Level, Section) are required.');
        return res.redirect('/admin/students/add');
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const hashedPassword = await bcrypt.hash(password, 10);
        const [userResult] = await connection.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, hashedPassword, 'student']
        );
        const newUserId = userResult.insertId;

        await connection.query(
            'INSERT INTO students (user_id, student_id_number, department_id, year_level, section) VALUES (?, ?, ?, ?, ?)',
            [newUserId, student_id_number, department_id, year_level, section]
        );

        await connection.commit();
        req.flash('success_msg', 'Student added successfully.');
        res.redirect('/admin/students');

    } catch (error) {
        await connection.rollback();
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            req.flash('error_msg', 'Could not add student. Username or Student ID may already exist.');
        } else {
            req.flash('error_msg', 'Could not add student.');
        }
        res.redirect('/admin/students');
    } finally {
        connection.release();
    }
};

const showEditStudentForm = async (req, res) => {
    try {
        const { id } = req.params; // student_id
        const query = `
            SELECT s.student_id, s.student_id_number, s.department_id, d.department_name, s.year_level, s.section, u.username, u.user_id
            FROM students s
            JOIN users u ON s.user_id = u.user_id
            LEFT JOIN departments d ON s.department_id = d.department_id
            WHERE s.student_id = ?
        `;
        const [students] = await pool.query(query, [id]);
        if (students.length === 0) {
            req.flash('error_msg', 'Student not found.');
            return res.redirect('/admin/students');
        }
        const [departments] = await pool.query('SELECT * FROM departments ORDER BY department_name');
        res.render('admin/student_form', {
            user: req.user,
            active: 'students',
            action: 'edit',
            student: students[0],
            departments,
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Students', link: '/admin/students' },
                { name: 'Edit Student' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Server error.');
        res.redirect('/admin/students');
    }
};

const editStudent = async (req, res) => {
    const { id } = req.params; // student_id
    const { username, department_id, year_level, section, user_id } = req.body; // user_id is from hidden input in form
    try {
        if (!username || !department_id || !year_level || !section) {
            req.flash('error_msg', 'Username, department, year level, and section are required.');
            return res.redirect(`/admin/students/edit/${id}`);
        }
        
        await pool.query('UPDATE users SET username = ? WHERE user_id = ?', [username, user_id]);
        await pool.query('UPDATE students SET department_id = ?, year_level = ?, section = ? WHERE student_id = ?', [department_id, year_level, section, id]);

        req.flash('success_msg', 'Student updated successfully.');
        res.redirect('/admin/students');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update student. Username may already be in use.');
        res.redirect('/admin/students');
    }
};

const deleteStudent = async (req, res) => {
    try {
        const { id } = req.params; // student_id
        const [students] = await pool.query('SELECT user_id FROM students WHERE student_id = ?', [id]);
        if (students.length > 0) {
            const userId = students[0].user_id;
            await pool.query('DELETE FROM users WHERE user_id = ?', [userId]); // Cascade delete will handle the students table
            req.flash('success_msg', 'Student deleted successfully.');
        } else {
            req.flash('error_msg', 'Student not found.');
        }
        res.redirect('/admin/students');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not delete student.');
        res.redirect('/admin/students');
    }
};

const resetStudentPassword = async (req, res) => {
    try {
        const { id } = req.params; // user_id
        const newPassword = 'password123'; // Default reset password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        
        await pool.query('UPDATE users SET password = ? WHERE user_id = ?', [hashedPassword, id]);
        
        req.flash('success_msg', `Password reset successfully to: ${newPassword}`);
        res.redirect('/admin/students');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not reset password.');
        res.redirect('/admin/students');
    }
};

const getResultsPage = async (req, res) => {
    const { search, page, limit, offset } = parseListParams(req.query);
    try {
        const searchFilter = buildSearchFilter(search, ['u.username', 'es.title']);
        const whereClause = searchFilter.clause ? `WHERE ${searchFilter.clause}` : '';

        const [[countRow]] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM exam_results er
             JOIN students s ON er.student_id = s.student_id
             JOIN users u ON s.user_id = u.user_id
             JOIN exam_sets es ON er.exam_id = es.exam_id
             ${whereClause}`,
            searchFilter.params
        );

        const [results] = await pool.query(
            `SELECT 
                u.username AS student_name,
                es.title AS exam_title,
                es.total_questions,
                er.score,
                er.student_id,
                er.exam_id,
                er.submission_date
            FROM exam_results er
            JOIN students s ON er.student_id = s.student_id
            JOIN users u ON s.user_id = u.user_id
            JOIN exam_sets es ON er.exam_id = es.exam_id
            ${whereClause}
            ORDER BY er.submission_date DESC
            LIMIT ? OFFSET ?`,
            [...searchFilter.params, limit, offset]
        );

        res.render('admin/results', {
            user: req.user,
            active: 'results',
            results,
            search,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/admin/dashboard' },
                { name: 'Results' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not load results.');
        res.redirect('/admin/dashboard');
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
    listStudents,
    showAddStudentForm,
    addStudent,
    showEditStudentForm,
    editStudent,
    deleteStudent,
    resetStudentPassword,
    showAddInstructorForm,
    listInstructors,
    addInstructor,
    deleteInstructor,
    editInstructor,
    showEditInstructorForm,
    resetInstructorPassword,
    getResultsPage,
};