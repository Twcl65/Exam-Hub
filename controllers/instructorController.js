const pool = require('../config/db');
const bcrypt = require('bcrypt');
const path = require('path');
const xlsx = require('xlsx');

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

// --- WEB PAGE RENDERERS (from previous steps) ---
const getDashboard = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'You are not registered as an instructor.');
            return res.redirect('/auth/login');
        }

        const [statsRows] = await pool.query(
            `
            SELECT
                (SELECT COUNT(DISTINCT subject_id) FROM exam_sets WHERE instructor_id = ?) AS subjects,
                (SELECT COUNT(*) FROM exam_sets WHERE instructor_id = ?) AS exams,
                (SELECT COUNT(*) FROM questions q JOIN exam_sets es ON q.exam_id = es.exam_id WHERE es.instructor_id = ?) AS questions,
                (SELECT COUNT(DISTINCT er.student_id) FROM exam_results er JOIN exam_sets es ON er.exam_id = es.exam_id WHERE es.instructor_id = ?) AS students,
                (SELECT SUM(CASE WHEN er.score >= 50 THEN 1 ELSE 0 END) FROM exam_results er JOIN exam_sets es ON er.exam_id = es.exam_id WHERE es.instructor_id = ?) AS passed,
                (SELECT SUM(CASE WHEN er.score < 50 THEN 1 ELSE 0 END) FROM exam_results er JOIN exam_sets es ON er.exam_id = es.exam_id WHERE es.instructor_id = ?) AS failed
        `,
            Array(6).fill(instructorId)
        );
        const statsRow = statsRows[0] || {};

        const [examStatusBreakdown] = await pool.query(
            `
            SELECT status, COUNT(*) AS count
            FROM exam_sets
            WHERE instructor_id = ?
            GROUP BY status
        `,
            [instructorId]
        );

        const [subjectSummary] = await pool.query(
            `
            SELECT 
                COALESCE(s.subject_name, 'Unassigned') AS subject_name,
                COUNT(es.exam_id) AS exam_count
            FROM exam_sets es
            LEFT JOIN subjects s ON s.subject_id = es.subject_id
            WHERE es.instructor_id = ?
            GROUP BY s.subject_id
            ORDER BY exam_count DESC
            LIMIT 5
        `,
            [instructorId]
        );

        const [recentExams] = await pool.query(
            `
            SELECT es.exam_id, es.title, es.status, es.start_date, es.end_date, s.subject_name,
                   (SELECT COUNT(*) FROM questions q WHERE q.exam_id = es.exam_id) AS question_count
            FROM exam_sets es
            LEFT JOIN subjects s ON s.subject_id = es.subject_id
            WHERE es.instructor_id = ?
            ORDER BY es.exam_id DESC
            LIMIT 6
        `,
            [instructorId]
        );

        const [recentResults] = await pool.query(
            `
            SELECT 
                u.username AS student_name,
                es.title AS exam_title,
                es.total_questions,
                er.score,
                er.submission_date
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            JOIN students st ON er.student_id = st.student_id
            JOIN users u ON st.user_id = u.user_id
            WHERE es.instructor_id = ?
            ORDER BY er.submission_date DESC
            LIMIT 6
        `,
            [instructorId]
        );

        res.render('instructor/dashboard', {
            user: req.user,
            active: 'dashboard',
            stats: {
                subjects: statsRow.subjects || 0,
                exams: statsRow.exams || 0,
                questions: statsRow.questions || 0,
                students: statsRow.students || 0,
                passed: statsRow.passed || 0,
                failed: statsRow.failed || 0,
            },
            examStatusBreakdown,
            subjectSummary,
            recentExams,
            recentResults,
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' }
            ]
        });
    } catch (error) {
        console.error('Instructor dashboard error:', error);
        req.flash('error_msg', 'Could not load dashboard.');
        res.redirect('/auth/login');
    }
};

const getQuestionsPage = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'You are not registered as an instructor.');
            return res.redirect('/auth/login');
        }

        const { search, page, limit, offset } = parseListParams(req.query);
        const selectedExam = req.query.exam || '';

        const filters = ['es.instructor_id = ?'];
        const params = [instructorId];

        if (selectedExam) {
            filters.push('es.exam_id = ?');
            params.push(selectedExam);
        }

        const searchFilter = buildSearchFilter(search, ['q.question_text', 'es.title', 's.subject_name']);
        if (searchFilter.clause) {
            filters.push(searchFilter.clause);
            params.push(...searchFilter.params);
        }

        const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

        const [[countRow]] = await pool.query(
            `
            SELECT COUNT(*) AS total
            FROM questions q
            JOIN exam_sets es ON q.exam_id = es.exam_id
            LEFT JOIN subjects s ON s.subject_id = es.subject_id
            ${whereClause}
        `,
            params
        );

        const [questions] = await pool.query(
            `
            SELECT 
                q.question_id,
                q.question_text,
                q.correct_answer,
                es.title AS exam_title,
                s.subject_name
            FROM questions q
            JOIN exam_sets es ON q.exam_id = es.exam_id
            LEFT JOIN subjects s ON s.subject_id = es.subject_id
            ${whereClause}
            ORDER BY es.title, q.question_id
            LIMIT ? OFFSET ?
        `,
            [...params, limit, offset]
        );

        const [examOptions] = await pool.query(
            'SELECT exam_id, title FROM exam_sets WHERE instructor_id = ? ORDER BY title',
            [instructorId]
        );

        res.render('instructor/questions', {
            user: req.user,
            active: 'questions',
            questions,
            exams: examOptions,
            search,
            selectedExam,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Question Bank' }
            ]
        });
    } catch (error) {
        console.error('Questions page error:', error);
        req.flash('error_msg', 'Unable to load question bank.');
        res.redirect('/instructor/dashboard');
    }
};

const getExamsPage = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'You are not registered as an instructor.');
            return res.redirect('/auth/login');
        }

        const { search, page, limit, offset } = parseListParams(req.query);
        const statusFilter = req.query.status || '';

        const filters = ['es.instructor_id = ?'];
        const params = [instructorId];

        if (statusFilter) {
            filters.push('es.status = ?');
            params.push(statusFilter);
        }

        const searchFilter = buildSearchFilter(search, ['es.title', 's.subject_name']);
        if (searchFilter.clause) {
            filters.push(searchFilter.clause);
            params.push(...searchFilter.params);
        }

        const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

        const [[countRow]] = await pool.query(
            `
            SELECT COUNT(*) AS total
            FROM exam_sets es
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            ${whereClause}
        `,
            params
        );

        const [exams] = await pool.query(
            `
            SELECT 
                es.exam_id,
                es.title,
                es.description,
                es.status,
                es.start_date,
                es.end_date,
                es.time_limit,
                es.randomize_questions,
                s.subject_name,
                (SELECT COUNT(*) FROM questions q WHERE q.exam_id = es.exam_id) AS question_count,
                (SELECT COUNT(*) FROM exam_results er WHERE er.exam_id = es.exam_id) AS taken_count
            FROM exam_sets es
            LEFT JOIN subjects s ON es.subject_id = s.subject_id
            ${whereClause}
            ORDER BY es.exam_id DESC
            LIMIT ? OFFSET ?
        `,
            [...params, limit, offset]
        );

        res.render('instructor/exams', {
            user: req.user,
            active: 'exams',
            exams,
            search,
            statusFilter,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Exams' }
            ]
        });
    } catch (error) {
        console.error('Exams page error:', error);
        req.flash('error_msg', 'Unable to load exams.');
        res.redirect('/instructor/dashboard');
    }
};

const getResultsPage = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'You are not registered as an instructor.');
            return res.redirect('/auth/login');
        }

        const { search, page, limit, offset } = parseListParams(req.query);
        const selectedExam = req.query.exam || '';

        const filters = ['es.instructor_id = ?'];
        const params = [instructorId];

        if (selectedExam) {
            filters.push('es.exam_id = ?');
            params.push(selectedExam);
        }

        const searchFilter = buildSearchFilter(search, ['u.username', 'es.title']);
        if (searchFilter.clause) {
            filters.push(searchFilter.clause);
            params.push(...searchFilter.params);
        }

        const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

        const [[countRow]] = await pool.query(
            `
            SELECT COUNT(*) AS total
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            JOIN students s ON er.student_id = s.student_id
            JOIN users u ON s.user_id = u.user_id
            ${whereClause}
        `,
            params
        );

        const [results] = await pool.query(
            `
            SELECT 
                u.username AS student_name,
                es.title AS exam_title,
                es.total_questions,
                er.score,
                er.submission_date
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            JOIN students s ON er.student_id = s.student_id
            JOIN users u ON s.user_id = u.user_id
            ${whereClause}
            ORDER BY er.submission_date DESC
            LIMIT ? OFFSET ?
        `,
            [...params, limit, offset]
        );

        const [examOptions] = await pool.query(
            'SELECT exam_id, title FROM exam_sets WHERE instructor_id = ? ORDER BY title',
            [instructorId]
        );

        res.render('instructor/results', {
            user: req.user,
            active: 'results',
            results,
            exams: examOptions,
            search,
            selectedExam,
            pagination: buildPaginationMeta(countRow.total, page, limit),
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Results' }
            ]
        });
    } catch (error) {
        console.error('Results page error:', error);
        req.flash('error_msg', 'Unable to load results.');
        res.redirect('/instructor/dashboard');
    }
};

// --- EXAM MANAGEMENT ---

const showAddExamForm = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'Could not identify your instructor profile.');
            return res.redirect('/instructor/dashboard');
        }

        const [instructorData] = await pool.query('SELECT i.department_id, d.department_name FROM instructors i JOIN departments d ON i.department_id = d.department_id WHERE i.instructor_id = ?', [instructorId]);
        if (!instructorData.length || !instructorData[0].department_id) {
            req.flash('error_msg', 'You are not assigned to a department. Please contact an administrator.');
            return res.render('instructor/exam_form', {
                user: req.user,
                active: 'exams',
                action: 'add',
                exam: {},
                subjects: [],
                departmentName: null,
                breadcrumbs: [
                    { name: 'Dashboard', link: '/instructor/dashboard' },
                    { name: 'Exams', link: '/instructor/exams' },
                    { name: 'Create Exam' }
                ]
            });
        }

        const departmentId = instructorData[0].department_id;
        const departmentName = instructorData[0].department_name;
        const [subjects] = await pool.query('SELECT * FROM subjects WHERE department_id = ? ORDER BY subject_name', [departmentId]);

        res.render('instructor/exam_form', {
            user: req.user,
            active: 'exams',
            action: 'add',
            exam: {},
            subjects: subjects,
            departmentName: departmentName,
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Exams', link: '/instructor/exams' },
                { name: 'Create Exam' }
            ]
        });
    } catch (error) {
        console.error('showAddExamForm error:', error);
        req.flash('error_msg', 'There was an error loading the exam creation form.');
        res.redirect('/instructor/dashboard');
    }
};

const addExam = async (req, res) => {
    const { title, description, subject_id, time_limit, start_date, end_date, randomize_questions, year_level, section, total_questions } = req.body;
    const instructorId = await getInstructorId(req.user.userId);

    if (!title || !subject_id || !time_limit || !year_level || !section || total_questions === undefined || total_questions < 0) { // Basic validation
        req.flash('error_msg', 'Title, Subject, Time Limit, Year Level, Section, and Total Questions (non-negative) are required.');
        return res.redirect('/instructor/exams/add');
    }

    try {
        const [instructorData] = await pool.query('SELECT department_id FROM instructors WHERE instructor_id = ?', [instructorId]);
        if (!instructorData.length || !instructorData[0].department_id) {
            req.flash('error_msg', 'Instructor department not found.');
            return res.redirect('/instructor/exams/add');
        }
        const departmentId = instructorData[0].department_id;

        await pool.query(
            'INSERT INTO exam_sets (title, description, subject_id, time_limit, instructor_id, start_date, end_date, randomize_questions, department_id, year_level, section, total_questions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [title, description, subject_id, time_limit, instructorId, start_date || null, end_date || null, !!randomize_questions, departmentId, year_level, section, total_questions]
        );
        req.flash('success_msg', 'Exam created successfully. You can now add questions.');
        res.redirect('/instructor/exams');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not create exam.');
        res.redirect('/instructor/exams');
    }
};

const showEditExamForm = async (req, res) => {
    try {
        const { id } = req.params;
        const instructorId = await getInstructorId(req.user.userId);

        const [exams] = await pool.query('SELECT es.*, es.section, d.department_name FROM exam_sets es JOIN departments d ON es.department_id = d.department_id WHERE es.exam_id = ? AND es.instructor_id = ?', [id, instructorId]);
        if (exams.length === 0) {
            req.flash('error_msg', 'Exam not found or you do not have permission to edit it.');
            return res.redirect('/instructor/exams');
        }

        const [instructor] = await pool.query('SELECT department_id FROM instructors WHERE instructor_id = ?', [instructorId]);
        const departmentId = instructor.length ? instructor[0].department_id : null;

        let subjects = [];
        if (departmentId) {
            [subjects] = await pool.query('SELECT * FROM subjects WHERE department_id = ? ORDER BY subject_name', [departmentId]);
        } else {
            req.flash('error_msg', 'You are not assigned to a department; cannot determine subject list.');
        }

        res.render('instructor/exam_form', {
            user: req.user,
            active: 'exams',
            action: 'edit',
            exam: exams[0],
            subjects: subjects,
            departmentName: exams[0].department_name, // Pass department name for display
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Exams', link: '/instructor/exams' },
                { name: 'Edit Exam' }
            ]
        });
    } catch (error) {
        console.error('showEditExamForm error:', error);
        req.flash('error_msg', 'There was an error loading the exam editing form.');
        res.redirect('/instructor/exams');
    }
};

const editExam = async (req, res) => {
    const { id } = req.params;
    const { title, description, subject_id, time_limit, status, start_date, end_date, randomize_questions, year_level, section, total_questions } = req.body;
    const instructorId = await getInstructorId(req.user.userId);

    if (!title || !subject_id || !time_limit || !year_level || !section || total_questions === undefined || total_questions < 0) { // Basic validation
        req.flash('error_msg', 'Title, Subject, Time Limit, Year Level, Section, and Total Questions (non-negative) are required.');
        return res.redirect(`/instructor/exams/edit/${id}`);
    }

    try {
        await pool.query(
            'UPDATE exam_sets SET title = ?, description = ?, subject_id = ?, time_limit = ?, status = ?, start_date = ?, end_date = ?, randomize_questions = ?, year_level = ?, section = ?, total_questions = ? WHERE exam_id = ? AND instructor_id = ?',
            [title, description, subject_id, time_limit, status, start_date || null, end_date || null, !!randomize_questions, year_level, section, total_questions, id, instructorId]
        );
        req.flash('success_msg', 'Exam updated successfully.');
        res.redirect('/instructor/exams');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update exam.');
        res.redirect('/instructor/exams');
    }
};

const deleteExam = async (req, res) => {
    const { id } = req.params;
    const instructorId = await getInstructorId(req.user.userId);
    await pool.query('DELETE FROM exam_sets WHERE exam_id = ? AND instructor_id = ?', [id, instructorId]);
    req.flash('success_msg', 'Exam deleted successfully.');
    res.redirect('/instructor/exams');
};

// --- QUESTION BANK MANAGEMENT ---

const showAddQuestionForm = async (req, res) => {
    const instructorId = await getInstructorId(req.user.userId);
    const [exams] = await pool.query('SELECT exam_id, title FROM exam_sets WHERE instructor_id = ?', [instructorId]);
    res.render('instructor/question_form', {
        user: req.user,
        active: 'questions',
        action: 'add',
        question: {},
        exams: exams,
        breadcrumbs: [
            { name: 'Dashboard', link: '/instructor/dashboard' },
            { name: 'Question Bank', link: '/instructor/questions' },
            { name: 'Add Question' }
        ]
    });
};

const showImportForm = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'Could not identify your instructor profile.');
            return res.redirect('/instructor/dashboard');
        }

        const [exams] = await pool.query('SELECT exam_id, title FROM exam_sets WHERE instructor_id = ? ORDER BY title', [instructorId]);

        res.render('instructor/question_import', {
            pageTitle: 'Import Questions',
            user: req.user,
            active: 'questions',
            exams: exams,
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Question Bank', link: '/instructor/questions' },
                { name: 'Import Questions' }
            ]
        });
    } catch (error) {
        console.error('showImportForm error:', error);
        req.flash('error_msg', 'There was an error loading the import form.');
        res.redirect('/instructor/questions');
    }
};

const importQuestions = async (req, res) => {
    const { exam_id } = req.body;
    const file = req.file;

    if (!file || !exam_id) {
        req.flash('error_msg', 'Please select an exam and upload a file.');
        return res.redirect('/instructor/questions/import');
    }

    try {
        let workbook;
        if (path.extname(file.originalname).toLowerCase() === '.csv') {
            const fileContent = file.buffer.toString('utf8');
            workbook = xlsx.read(fileContent, { type: 'string' });
        } else {
            workbook = xlsx.read(file.buffer, { type: 'buffer' });
        }

        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = xlsx.utils.sheet_to_json(worksheet);

        if (!Array.isArray(jsonData) || jsonData.length === 0) {
            req.flash('error_msg', 'The uploaded file is empty or in an invalid format.');
            return res.redirect('/instructor/questions/import');
        }

        const questionData = jsonData.map((row, index) => {
            const question_text = String(row.question_text === 0 ? '0' : row.question_text || '');
            const choice_a = String(row.choice_a === 0 ? '0' : row.choice_a || '');
            const choice_b = String(row.choice_b === 0 ? '0' : row.choice_b || '');
            const choice_c = String(row.choice_c === 0 ? '0' : row.choice_c || '');
            const choice_d = String(row.choice_d === 0 ? '0' : row.choice_d || '');
            const correct_answer = String(row.correct_answer === 0 ? '0' : row.correct_answer || '').toUpperCase();

            const requiredFields = {
                question_text,
                choice_a,
                choice_b,
                choice_c,
                choice_d,
                correct_answer
            };

            for (const field in requiredFields) {
                // Check if the field is explicitly null, undefined, or an empty string after trimming
                // This handles cases where numeric 0 might be interpreted as empty
                if (requiredFields[field] === null || requiredFields[field] === undefined || (typeof requiredFields[field] === 'string' && requiredFields[field].trim() === '')) {
                    throw new Error(`Missing required column '${field}' in row ${index + 2}. (Row ${index + 1} in your spreadsheet, accounting for 0-based index and header row.)`);
                }
            }
            if (!['A', 'B', 'C', 'D'].includes(correct_answer)) {
                 throw new Error(`Invalid correct_answer value "${correct_answer}" in row ${index + 2}. It must be A, B, C, or D.`);
            }

            return [exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer];
        });

        if (questionData.length > 0) {
            await pool.query(
                'INSERT INTO questions (exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer) VALUES ?',
                [questionData]
            );
        }

        req.flash('success_msg', `${questionData.length} questions imported successfully.`);
        res.redirect(`/instructor/questions?exam=${exam_id}`);

    } catch (error) {
        console.error('importQuestions error:', error);
        req.flash('error_msg', `Failed to import questions: ${error.message}`);
        res.redirect('/instructor/questions/import');
    }
};

const addQuestion = async (req, res) => {
    const { exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer } = req.body;
    // Basic validation
    if (!exam_id || !question_text || !choice_a || !choice_b || !choice_c || !choice_d || !correct_answer) {
        req.flash('error_msg', 'All fields are required.');
        return res.redirect('/instructor/questions/add');
    }
    try {
        await pool.query(
            'INSERT INTO questions (exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer]
        );
        req.flash('success_msg', 'Question added successfully.');
        res.redirect('/instructor/questions');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not add question.');
        res.redirect('/instructor/questions');
    }
};

const showEditQuestionForm = async (req, res) => {
    const { id } = req.params; // question_id
    const instructorId = await getInstructorId(req.user.userId);

    const [questions] = await pool.query(`
        SELECT q.* FROM questions q
        JOIN exam_sets es ON q.exam_id = es.exam_id
        WHERE q.question_id = ? AND es.instructor_id = ?
    `, [id, instructorId]);

    if (questions.length === 0) {
        req.flash('error_msg', 'Question not found or you do not have permission to edit it.');
        return res.redirect('/instructor/questions');
    }

    const [exams] = await pool.query('SELECT exam_id, title FROM exam_sets WHERE instructor_id = ?', [instructorId]);
    res.render('instructor/question_form', {
        user: req.user,
        active: 'questions',
        action: 'edit',
        question: questions[0],
        exams: exams,
        breadcrumbs: [
            { name: 'Dashboard', link: '/instructor/dashboard' },
            { name: 'Question Bank', link: '/instructor/questions' },
            { name: 'Edit Question' }
        ]
    });
};

const editQuestion = async (req, res) => {
    const { id } = req.params; // question_id
    const { exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer } = req.body;
    if (!exam_id || !question_text || !choice_a || !choice_b || !choice_c || !choice_d || !correct_answer) {
        req.flash('error_msg', 'All fields are required.');
        return res.redirect(`/instructor/questions/edit/${id}`);
    }
    try {
        await pool.query(
            'UPDATE questions SET exam_id = ?, question_text = ?, choice_a = ?, choice_b = ?, choice_c = ?, choice_d = ?, correct_answer = ? WHERE question_id = ?',
            [exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer, id]
        );
        req.flash('success_msg', 'Question updated successfully.');
        res.redirect('/instructor/questions');
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Could not update question.');
        res.redirect('/instructor/questions');
    }
};

const deleteQuestion = async (req, res) => {
    const { id } = req.params; // question_id
    // We don't need to check instructorId here since the form to delete is only shown for their questions.
    await pool.query('DELETE FROM questions WHERE question_id = ?', [id]);
    req.flash('success_msg', 'Question deleted successfully.');
    res.redirect('/instructor/questions');
};

const updateExamStatus = async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    const allowedStatuses = ['draft', 'published'];
    if (!allowedStatuses.includes(status)) {
        req.flash('error_msg', 'Invalid status selected.');
        return res.redirect('/instructor/exams');
    }

    try {
        const instructorId = await getInstructorId(req.user.userId);
        await pool.query(
            'UPDATE exam_sets SET status = ? WHERE exam_id = ? AND instructor_id = ?',
            [status, id, instructorId]
        );
        req.flash('success_msg', `Exam status updated to ${status}.`);
        res.redirect('/instructor/exams');
    } catch (error) {
        console.error('updateExamStatus error:', error);
        req.flash('error_msg', 'Could not update exam status.');
        res.redirect('/instructor/exams');
    }
};

const getActivityPage = async (req, res) => {
    try {
        const instructorId = await getInstructorId(req.user.userId);
        if (!instructorId) {
            req.flash('error_msg', 'You are not registered as an instructor.');
            return res.redirect('/auth/login');
        }

        const [[studentTotals]] = await pool.query('SELECT COUNT(*) AS total FROM students');
        const totalStudents = studentTotals.total || 0;

        const [examEngagement] = await pool.query(
            `
            SELECT 
                es.exam_id,
                es.title,
                COUNT(DISTINCT er.student_id) AS taken_count
            FROM exam_sets es
            LEFT JOIN exam_results er ON er.exam_id = es.exam_id
            WHERE es.instructor_id = ?
            GROUP BY es.exam_id
        `,
            [instructorId]
        );

        const [studentAttempts] = await pool.query(
            `
            SELECT 
                u.username,
                COUNT(er.exam_id) AS attempt_count
            FROM exam_results er
            JOIN exam_sets es ON er.exam_id = es.exam_id
            JOIN students st ON er.student_id = st.student_id
            JOIN users u ON st.user_id = u.user_id
            WHERE es.instructor_id = ?
            GROUP BY u.user_id
            ORDER BY attempt_count DESC, u.username
            LIMIT 10
        `,
            [instructorId]
        );

        const engagementWithGaps = examEngagement.map(exam => ({
            ...exam,
            not_taken: Math.max(totalStudents - exam.taken_count, 0),
        }));

        res.render('instructor/activity', {
            user: req.user,
            active: 'activity',
            totalStudents,
            examEngagement: engagementWithGaps,
            studentAttempts,
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Student Activity' }
            ]
        });
    } catch (error) {
        console.error('Activity page error:', error);
        req.flash('error_msg', 'Unable to load student activity.');
        res.redirect('/instructor/dashboard');
    }
};

const getProfilePage = async (req, res) => {
    try {
        const [users] = await pool.query('SELECT username FROM users WHERE user_id = ?', [req.user.userId]);
        const profile = users[0] || { username: '' };
        res.render('instructor/profile', {
            user: req.user,
            active: 'profile',
            profile,
            breadcrumbs: [
                { name: 'Dashboard', link: '/instructor/dashboard' },
                { name: 'Profile' }
            ]
        });
    } catch (error) {
        console.error('Profile page error:', error);
        req.flash('error_msg', 'Unable to load profile.');
        res.redirect('/instructor/dashboard');
    }
};

const updateProfile = async (req, res) => {
    const { username } = req.body;
    if (!username) {
        req.flash('error_msg', 'Username is required.');
        return res.redirect('/instructor/profile');
    }

    try {
        await pool.query('UPDATE users SET username = ? WHERE user_id = ?', [username.trim(), req.user.userId]);
        req.flash('success_msg', 'Profile updated successfully.');
    } catch (error) {
        console.error('updateProfile error:', error);
        req.flash('error_msg', 'Could not update profile. Username may already exist.');
    }
    res.redirect('/instructor/profile');
};

const changePassword = async (req, res) => {
    const { current_password, new_password, confirm_password } = req.body;
    if (!current_password || !new_password || !confirm_password) {
        req.flash('error_msg', 'All password fields are required.');
        return res.redirect('/instructor/profile');
    }
    if (new_password !== confirm_password) {
        req.flash('error_msg', 'New password and confirmation do not match.');
        return res.redirect('/instructor/profile');
    }

    try {
        const [users] = await pool.query('SELECT password FROM users WHERE user_id = ?', [req.user.userId]);
        if (!users.length) {
            req.flash('error_msg', 'User not found.');
            return res.redirect('/instructor/profile');
        }
        const passwordMatch = await bcrypt.compare(current_password, users[0].password);
        if (!passwordMatch) {
            req.flash('error_msg', 'Current password is incorrect.');
            return res.redirect('/instructor/profile');
        }
        const hashedPassword = await bcrypt.hash(new_password, 10);
        await pool.query('UPDATE users SET password = ? WHERE user_id = ?', [hashedPassword, req.user.userId]);
        req.flash('success_msg', 'Password updated successfully.');
    } catch (error) {
        console.error('changePassword error:', error);
        req.flash('error_msg', 'Could not update password.');
    }
    res.redirect('/instructor/profile');
};

// --- API METHODS ---

// GET /instructors
const getAllInstructors = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT i.instructor_id, u.username, d.department_name 
             FROM instructors i 
             JOIN users u ON i.user_id = u.user_id
             LEFT JOIN departments d ON i.department_id = d.department_id`
        );
        res.json(rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// GET /instructors/:id
const getInstructorById = async (req, res) => {
    const { id } = req.params;
    try {
        const [rows] = await pool.query(
            `SELECT i.instructor_id, u.username, d.department_name 
             FROM instructors i 
             JOIN users u ON i.user_id = u.user_id 
             LEFT JOIN departments d ON i.department_id = d.department_id
             WHERE i.instructor_id = ?`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ message: 'Instructor not found' });
        }
        res.json(rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// POST /instructors
const createInstructor = async (req, res) => {
    const { user_id, department_id } = req.body;
    if (!user_id) {
        return res.status(400).json({ message: 'user_id is required' });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [users] = await connection.query('SELECT role FROM users WHERE user_id = ?', [user_id]);
        if (users.length === 0 || (users[0].role !== 'instructor' && users[0].role !== 'head')) {
            await connection.rollback();
            return res.status(400).json({ message: 'A valid user_id with role "instructor" or "head" is required' });
        }

        const [result] = await connection.query(
            'INSERT INTO instructors (user_id, department_id) VALUES (?, ?)',
            [user_id, department_id]
        );
        
        await connection.commit();
        res.status(201).json({ message: 'Instructor created successfully', instructorId: result.insertId });

    } catch (error) {
        await connection.rollback();
        console.error(error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'This user is already registered as an instructor.' });
        }
        res.status(500).json({ message: 'Server error' });
    } finally {
        connection.release();
    }
};

// PUT /instructors/:id
const updateInstructor = async (req, res) => {
    const { id } = req.params;
    const { department_id } = req.body;

    if (!department_id) {
        return res.status(400).json({ message: 'department_id is required' });
    }

    try {
        const [result] = await pool.query(
            'UPDATE instructors SET department_id = ? WHERE instructor_id = ?',
            [department_id, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Instructor not found' });
        }

        res.json({ message: 'Instructor updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// DELETE /instructors/:id
const deleteInstructor = async (req, res) => {
    const { id } = req.params;
    try {
        const [result] = await pool.query('DELETE FROM instructors WHERE instructor_id = ?', [id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Instructor not found' });
        }
        res.json({ message: 'Instructor deleted successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Helper function to get instructor_id from user_id
const getInstructorId = async (userId) => {
    const [instructor] = await pool.query('SELECT instructor_id FROM instructors WHERE user_id = ?', [userId]);
    if (instructor.length > 0) {
        return instructor[0].instructor_id;
    }
    return null;
};


module.exports = {
    getDashboard,
    getQuestionsPage,
    getExamsPage,
    getResultsPage,
    getAllInstructors,
    showAddExamForm,
    addExam,
    showEditExamForm,
    editExam,
    deleteExam, // For instructors to delete their own exams
    showAddQuestionForm,
    showImportForm,
    addQuestion,
    importQuestions,
    showEditQuestionForm,
    editQuestion,
    deleteQuestion,
    updateExamStatus,
    getInstructorById,
    createInstructor,
    updateInstructor,
    deleteInstructor,
    getActivityPage,
    getProfilePage,
    updateProfile,
    changePassword,
};
