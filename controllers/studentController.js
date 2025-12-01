const pool = require('../config/db');
const bcrypt = require('bcrypt');

// Helper to get student_id from user_id
const getStudentId = async (userId) => {
    const [students] = await pool.query('SELECT student_id FROM students WHERE user_id = ?', [userId]);
    if (students.length > 0) {
        return students[0].student_id;
    }
    return null;
};

// --- DASHBOARD ---
const getDashboard = async (req, res) => {
    try {
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            req.flash('error_msg', 'You are not registered as a student.');
            return res.redirect('/auth/login');
        }

        // Get student's department, year_level and section
        const [studentRows] = await pool.query('SELECT department_id, year_level, section FROM students WHERE student_id = ?', [studentId]);
        const student = studentRows.length ? studentRows[0] : {};
        const departmentId = student.department_id;
        const yearLevel = student.year_level;
        const section = student.section;

        const examFilters = ["es.status = 'published'"];
        const examParams = [studentId];

        if (departmentId) {
            examFilters.push('es.department_id = ?');
            examParams.push(departmentId);
        } else {
            examFilters.push('1=0'); // No department, no exams
        }

        if (yearLevel) {
            examFilters.push('es.year_level = ?');
            examParams.push(yearLevel);
        } else {
            // If student has no year_level, they can't see any exams.
            examFilters.push('1=0');
        }

        if (section) {
            examFilters.push('es.section = ?');
            examParams.push(section);
        } else {
            // If student has no section, they can't see any exams.
            examFilters.push('1=0');
        }

        // Get all published exams with subject info, filtered by department
        const [availableExams] = await pool.query(`
            SELECT 
                es.exam_id,
                es.title,
                es.description,
                es.status,
                es.start_date,
                es.end_date,
                es.time_limit,
                es.total_questions,
                s.subject_name,
                u.username AS instructor_name,
                er.score,
                er.submission_date,
                CASE 
                    WHEN er.exam_id IS NOT NULL THEN 'completed'
                    WHEN es.status = 'draft' THEN 'closed'
                    WHEN es.start_date IS NOT NULL AND es.start_date > NOW() THEN 'scheduled'
                    WHEN es.end_date IS NOT NULL AND es.end_date < NOW() THEN 'closed'
                    ELSE 'available'
                END AS exam_status
            FROM exam_sets es
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            LEFT JOIN instructors i ON es.instructor_id = i.instructor_id
            LEFT JOIN users u ON i.user_id = u.user_id
            LEFT JOIN exam_results er ON er.exam_id = es.exam_id AND er.student_id = ?
            WHERE ${examFilters.join(' AND ')}
            ORDER BY es.exam_id DESC
        `, examParams);

        // Get unique subjects from available exams
        const subjectsMap = new Map();
        availableExams.forEach(exam => {
            if (exam.subject_name && !subjectsMap.has(exam.subject_name)) {
                subjectsMap.set(exam.subject_name, {
                    name: exam.subject_name,
                    examCount: 0,
                    completedCount: 0
                });
            }
            if (exam.subject_name) {
                const subject = subjectsMap.get(exam.subject_name);
                subject.examCount++;
                if (exam.exam_status === 'completed') {
                    subject.completedCount++;
                }
            }
        });

        // Get stats
        const [statsRows] = await pool.query(`
            SELECT 
                (SELECT COUNT(*) FROM exam_results WHERE student_id = ?) AS completedExams,
                (SELECT COUNT(*) FROM exam_sets es LEFT JOIN subjects s ON es.subject_id = s.subject_id WHERE es.status = 'published' AND s.department_id = ?) AS totalAvailable,
                (SELECT AVG(score) FROM exam_results WHERE student_id = ?) AS averageScore
        `, [studentId, departmentId, studentId]);

        const stats = statsRows[0] || {};
        
        // Convert averageScore to number (MySQL returns it as string/decimal)
        if (stats.averageScore !== null && stats.averageScore !== undefined) {
            stats.averageScore = parseFloat(stats.averageScore) || 0;
        } else {
            stats.averageScore = 0;
        }
        
        // Ensure other stats are numbers
        stats.completedExams = parseInt(stats.completedExams) || 0;
        stats.totalAvailable = parseInt(stats.totalAvailable) || 0;

        res.render('student/dashboard', {
            user: req.user,
            active: 'dashboard',
            availableExams,
            subjects: Array.from(subjectsMap.values()),
            stats,
            breadcrumbs: [
                { name: 'Dashboard', link: '/student/dashboard' }
            ]
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        req.flash('error_msg', 'Unable to load dashboard.');
        res.render('student/dashboard', {
            user: req.user,
            active: 'dashboard',
            availableExams: [],
            subjects: [],
            stats: {},
            breadcrumbs: [{ name: 'Dashboard', link: '/student/dashboard' }]
        });
    }
};

// --- EXAMS PAGE ---
const getExamsPage = async (req, res) => {
    try {
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            req.flash('error_msg', 'You are not registered as a student.');
            return res.redirect('/auth/login');
        }

        // Get student's department, year_level and section
        const [studentRows] = await pool.query('SELECT department_id, year_level, section FROM students WHERE student_id = ?', [studentId]);
        const student = studentRows.length ? studentRows[0] : {};
        const departmentId = student.department_id;
        const yearLevel = student.year_level;
        const section = student.section;

        const { status } = req.query;
        const filters = ['es.status = ?'];
        const params = ['published'];

        // Add department filter if the student has a department
        if (departmentId) {
            filters.push('es.department_id = ?');
            params.push(departmentId);
        } else {
            // If student has no department, they can't see any exams.
            // This condition will always be false.
            filters.push('1=0'); 
        }

        // Add year_level filter
        if (yearLevel) {
            filters.push('es.year_level = ?');
            params.push(yearLevel);
        } else {
            filters.push('1=0');
        }

        // Add section filter
        if (section) {
            filters.push('es.section = ?');
            params.push(section);
        } else {
            filters.push('1=0');
        }

        if (status && status !== 'all') {
            if (status === 'completed') {
                filters.push('er.student_id IS NOT NULL');
            } else if (status === 'available') {
                filters.push('er.student_id IS NULL');
                filters.push('(es.end_date IS NULL OR es.end_date > NOW())');
                filters.push('(es.start_date IS NULL OR es.start_date <= NOW())');
            } else if (status === 'closed') {
                filters.push('(es.end_date IS NOT NULL AND es.end_date < NOW())');
            }
        }

        const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

        const [exams] = await pool.query(`
            SELECT 
                es.exam_id,
                es.title,
                es.description,
                es.start_date,
                es.end_date,
                es.time_limit,
                es.total_questions,
                s.subject_name,
                u.username AS instructor_name,
                er.score,
                er.submission_date,
                CASE 
                    WHEN er.exam_id IS NOT NULL THEN 'completed'
                    WHEN es.end_date IS NOT NULL AND es.end_date < NOW() THEN 'closed'
                    WHEN es.start_date IS NOT NULL AND es.start_date > NOW() THEN 'scheduled'
                    ELSE 'available'
                END AS exam_status
            FROM exam_sets es
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            LEFT JOIN instructors i ON es.instructor_id = i.instructor_id
            LEFT JOIN users u ON i.user_id = u.user_id
            LEFT JOIN exam_results er ON er.exam_id = es.exam_id AND er.student_id = ?
            ${whereClause}
            ORDER BY es.exam_id DESC
        `, [studentId, ...params]);

        res.render('student/exams', {
            user: req.user,
            active: 'exams',
            exams,
            statusFilter: status || 'all',
            breadcrumbs: [
                { name: 'Dashboard', link: '/student/dashboard' },
                { name: 'My Exams' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not load exams.');
        res.redirect('/student/dashboard');
    }
};

// --- EXAM TAKING PAGE ---
const getExamTakingPage = async (req, res) => {
    try {
        const { exam_id } = req.params;
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            req.flash('error_msg', 'You are not registered as a student.');
            return res.redirect('/auth/login');
        }

        // Check if exam exists and is published
        const [exams] = await pool.query(`
            SELECT es.*, s.subject_name, u.username AS instructor_name
            FROM exam_sets es
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            LEFT JOIN instructors i ON es.instructor_id = i.instructor_id
            LEFT JOIN users u ON i.user_id = u.user_id
            WHERE es.exam_id = ? AND es.status = 'published'
        `, [exam_id]);

        if (exams.length === 0) {
            req.flash('error_msg', 'Exam not found or not available.');
            return res.redirect('/student/exams');
        }

        const exam = exams[0];

        // Check if already completed
        const [results] = await pool.query(
            'SELECT * FROM exam_results WHERE exam_id = ? AND student_id = ?',
            [exam_id, studentId]
        );

        if (results.length > 0) {
            req.flash('error_msg', 'You have already completed this exam.');
            return res.redirect(`/student/scores/${exam_id}`);
        }

        // Check exam availability window
        const now = new Date();
        if (exam.start_date && new Date(exam.start_date) > now) {
            req.flash('error_msg', 'This exam is not yet available.');
            return res.redirect('/student/exams');
        }
        if (exam.end_date && new Date(exam.end_date) < now) {
            req.flash('error_msg', 'This exam has closed.');
            return res.redirect('/student/exams');
        }

        // Get questions (randomize if needed and apply limit)
        let questionsQuery = 'SELECT * FROM questions WHERE exam_id = ?';
        const queryParams = [exam_id];

        if (exam.randomize_questions) {
            questionsQuery += ' ORDER BY RAND()';
        } else {
            questionsQuery += ' ORDER BY question_id';
        }

        if (exam.total_questions > 0) {
            questionsQuery += ' LIMIT ?';
            queryParams.push(exam.total_questions);
        }

        const [questions] = await pool.query(questionsQuery, queryParams);

        // Get saved answers if any
        const [savedAnswers] = await pool.query(
            'SELECT question_id, selected_answer FROM student_answers WHERE student_id = ? AND question_id IN (?)',
            [studentId, questions.map(q => q.question_id)]
        );

        const answersMap = new Map(savedAnswers.map(a => [a.question_id, a.selected_answer]));

        res.render('student/exam_page', {
            user: req.user,
            active: 'exams',
            exam,
            questions,
            savedAnswers: answersMap,
            breadcrumbs: [
                { name: 'Dashboard', link: '/student/dashboard' },
                { name: 'My Exams', link: '/student/exams' },
                { name: exam.title }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not load exam.');
        res.redirect('/student/exams');
    }
};

// --- SUBMIT EXAM ---
const submitExam = async (req, res) => {
    try {
        const { exam_id } = req.params;
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            return res.status(403).json({ message: 'You are not registered as a student.' });
        }

        // Check if already completed
        const [existing] = await pool.query(
            'SELECT * FROM exam_results WHERE exam_id = ? AND student_id = ?',
            [exam_id, studentId]
        );

        if (existing.length > 0) {
            return res.status(400).json({ message: 'You have already completed this exam.' });
        }

        // Get all questions for the exam
        const [questions] = await pool.query('SELECT question_id, correct_answer FROM questions WHERE exam_id = ?', [exam_id]);
        if (questions.length === 0) {
            return res.status(404).json({ message: 'No questions found for this exam.' });
        }

        // Get student's answers
        const [answers] = await pool.query(
            'SELECT question_id, selected_answer FROM student_answers WHERE student_id = ? AND question_id IN (?)',
            [studentId, questions.map(q => q.question_id)]
        );

        // Calculate score
        let correctCount = 0;
        const answerMap = new Map(answers.map(a => [a.question_id, a.selected_answer]));

        questions.forEach(question => {
            if (answerMap.has(question.question_id) && answerMap.get(question.question_id) === question.correct_answer) {
                correctCount++;
            }
        });

        const score = Math.round((correctCount / questions.length) * 100);

        // Save result
        await pool.query(
            'INSERT INTO exam_results (student_id, exam_id, score) VALUES (?, ?, ?)',
            [studentId, exam_id, score]
        );

        res.json({
            message: 'Exam submitted successfully',
            score,
            totalQuestions: questions.length,
            correctAnswers: correctCount
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// --- SCORES PAGE ---
const getScoresPage = async (req, res) => {
    try {
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            req.flash('error_msg', 'You are not registered as a student.');
            return res.redirect('/auth/login');
        }

        const [results] = await pool.query(`
            SELECT 
                er.result_id,
                er.exam_id,
                er.score,
                er.submission_date,
                es.title AS exam_title,
                es.description,
                es.total_questions,
                s.subject_name,
                u.username AS instructor_name
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            LEFT JOIN instructors i ON es.instructor_id = i.instructor_id
            LEFT JOIN users u ON i.user_id = u.user_id
            WHERE er.student_id = ?
            ORDER BY er.submission_date DESC
        `, [studentId]);

        // Calculate stats
        const totalExams = results.length;
        const averageScore = totalExams > 0 
            ? results.reduce((sum, r) => sum + r.score, 0) / totalExams 
            : 0;
        const passedCount = results.filter(r => r.score >= 50).length;

        res.render('student/scores', {
            user: req.user,
            active: 'scores',
            results,
            stats: {
                totalExams,
                averageScore: Math.round(averageScore),
                passedCount
            },
            breadcrumbs: [
                { name: 'Dashboard', link: '/student/dashboard' },
                { name: 'My Scores' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not load scores.');
        res.redirect('/student/dashboard');
    }
};

// --- VIEW EXAM RESULT ---
const getExamResult = async (req, res) => {
    try {
        const { exam_id } = req.params;
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            req.flash('error_msg', 'You are not registered as a student.');
            return res.redirect('/auth/login');
        }

        // Get result
        const [results] = await pool.query(`
            SELECT 
                er.*,
                es.title,
                es.description,
                es.total_questions,
                s.subject_name
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            WHERE er.exam_id = ? AND er.student_id = ?
        `, [exam_id, studentId]);

        if (results.length === 0) {
            req.flash('error_msg', 'Result not found.');
            return res.redirect('/student/scores');
        }

        const result = results[0];

        // Get questions with student answers
        const [questions] = await pool.query(`
            SELECT 
                q.*,
                sa.selected_answer
            FROM questions q
            LEFT JOIN student_answers sa ON sa.question_id = q.question_id AND sa.student_id = ?
            WHERE q.exam_id = ?
            ORDER BY q.question_id
        `, [studentId, exam_id]);

        res.render('student/exam_result', {
            user: req.user,
            active: 'scores',
            result,
            questions,
            breadcrumbs: [
                { name: 'Dashboard', link: '/student/dashboard' },
                { name: 'My Scores', link: '/student/scores' },
                { name: result.title }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not load result.');
        res.redirect('/student/scores');
    }
};

// --- PROFILE ---
const getProfilePage = async (req, res) => {
    try {
        const studentId = await getStudentId(req.user.userId);
        if (!studentId) {
            req.flash('error_msg', 'You are not registered as a student.');
            return res.redirect('/auth/login');
        }

        const [students] = await pool.query(`
            SELECT s.*, u.username, d.department_name, s.student_id_number, s.year_level, s.section
            FROM students s
            JOIN users u ON s.user_id = u.user_id
            LEFT JOIN departments d ON s.department_id = d.department_id
            WHERE s.student_id = ?
        `, [studentId]);

        if (students.length === 0) {
            req.flash('error_msg', 'Student profile not found.');
            return res.redirect('/student/dashboard');
        }

        res.render('student/profile', {
            user: req.user,
            active: 'profile',
            student: students[0],
            breadcrumbs: [
                { name: 'Dashboard', link: '/student/dashboard' },
                { name: 'Profile' }
            ]
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not load profile.');
        res.redirect('/student/dashboard');
    }
};

const updateProfile = async (req, res) => {
    try {
        const studentId = await getStudentId(req.user.userId);
        const { department_id, year_level } = req.body; // Removed username

        // Removed username validation as students can't change it.

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            // Removed username update logic.

            // Update student info
            if (department_id || year_level) {
                await connection.query(
                    'UPDATE students SET department_id = ?, year_level = ? WHERE student_id = ?',
                    [department_id || null, year_level || null, studentId]
                );
            }

            await connection.commit();
            req.flash('success_msg', 'Profile updated successfully.');
            res.redirect('/student/profile');
        } catch (error) {
            await connection.rollback();
            console.error(error);
            req.flash('error_msg', 'Could not update profile. Student ID or Department/Year Level may have issues.'); // Adjusted error message
            res.redirect('/student/profile');
        } finally {
            connection.release();
        }
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update profile.');
        res.redirect('/student/profile');
    }
};

const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword, confirmPassword } = req.body;

        if (!currentPassword || !newPassword || !confirmPassword) {
            req.flash('error_msg', 'All password fields are required.');
            return res.redirect('/student/profile');
        }

        if (newPassword !== confirmPassword) {
            req.flash('error_msg', 'New passwords do not match.');
            return res.redirect('/student/profile');
        }

        // Get current password hash
        const [users] = await pool.query('SELECT password FROM users WHERE user_id = ?', [req.user.userId]);
        if (users.length === 0) {
            req.flash('error_msg', 'User not found.');
            return res.redirect('/student/profile');
        }

        // Verify current password
        const isValid = await bcrypt.compare(currentPassword, users[0].password);
        if (!isValid) {
            req.flash('error_msg', 'Current password is incorrect.');
            return res.redirect('/student/profile');
        }

        // Update password
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await pool.query('UPDATE users SET password = ? WHERE user_id = ?', [hashedPassword, req.user.userId]);

        req.flash('success_msg', 'Password changed successfully.');
        res.redirect('/student/profile');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not change password.');
        res.redirect('/student/profile');
    }
};

// --- API METHODS (for admin) ---

const getAllStudents = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT s.student_id, u.username, s.department_id, d.department_name, s.year_level 
             FROM students s 
             JOIN users u ON s.user_id = u.user_id
             LEFT JOIN departments d ON s.department_id = d.department_id`
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

const getStudentById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query(
            `SELECT s.student_id, u.username, s.department_id, d.department_name, s.year_level 
             FROM students s 
             JOIN users u ON s.user_id = u.user_id 
             LEFT JOIN departments d ON s.department_id = d.department_id
             WHERE s.student_id = ?`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

const createStudent = async (req, res) => {
    const { user_id, department_id, year_level } = req.body;
    if (!user_id) {
        return res.status(400).json({ message: 'user_id is required' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [users] = await connection.query('SELECT role FROM users WHERE user_id = ?', [user_id]);
        if (users.length === 0 || users[0].role !== 'student') {
            await connection.rollback();
            return res.status(400).json({ message: 'A valid user_id with role "student" is required' });
        }

        const [result] = await connection.query(
            'INSERT INTO students (user_id, department_id, year_level) VALUES (?, ?, ?)',
            [user_id, department_id, year_level]
        );
        
        await connection.commit();
        res.status(201).json({ message: 'Student created successfully', studentId: result.insertId });

    } catch (error) {
        await connection.rollback();
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'This user is already registered as a student.' });
        }
        res.status(500).json({ message: 'Server error' });
    } finally {
            connection.release();
        }
};
const updateStudent = async (req, res) => {
    const { id } = req.params;
    const { department_id, year_level } = req.body;

    if (!department_id && !year_level) {
        return res.status(400).json({ message: 'No fields to update provided' });
    }

    try {
        const [result] = await pool.query(
            'UPDATE students SET department_id = ?, year_level = ? WHERE student_id = ?',
            [department_id, year_level, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }

        res.json({ message: 'Student updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

const deleteStudent = async (req, res) => {
    const { id } = req.params;
    try {
        const [result] = await pool.query('DELETE FROM students WHERE student_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Student not found' });
        }
        res.json({ message: 'Student deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    getDashboard,
    getExamsPage,
    getScoresPage,
    getExamTakingPage,
    submitExam,
    getExamResult,
    getProfilePage,
    updateProfile,
    changePassword,
    getAllStudents,
    getStudentById,
    createStudent,
    updateStudent,
    deleteStudent,
};
