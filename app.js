const express = require('express');
const dotenv = require('dotenv');
const path = require('path');
const cookieParser = require('cookie-parser');
const db = require('./config/db');

const session = require('express-session');
const flash = require('connect-flash');

// Load env vars
dotenv.config({ quiet: true });

const app = express();

// Cookie parser
app.use(cookieParser());

// Body parser
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Session middleware
app.use(session({
    secret: process.env.JWT_SECRET, // Reuse JWT secret for session secret
    resave: false,
    saveUninitialized: false,
    cookie: { secure: process.env.NODE_ENV === 'production' }
}));

// Flash middleware
app.use(flash());

// Global variables for views
app.use((req, res, next) => {
    res.locals.user = req.user || null; // req.user is set by our verifyToken middleware
    res.locals.success_msg = req.flash('success_msg');
    res.locals.error_msg = req.flash('error_msg');
    res.locals.error = req.flash('error'); // For compatibility with other libraries like Passport
    next();
});

// Set template engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Static folder
app.use(express.static(path.join(__dirname, 'public')));

// API response wrapper middleware (standardize JSON responses + include token)
const apiResponse = require('./middleware/apiResponse');
app.use(apiResponse);

// Set Content Security Policy
app.use((req, res, next) => {
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;"
    );
    next();
});


// Mount routers
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const instructorRoutes = require('./routes/instructorRoutes');
const studentRoutes = require('./routes/studentRoutes');
const userRoutes = require('./routes/userRoutes');
// API-only routers
const apiUsers = require('./routes/api/users');
const apiStudents = require('./routes/api/students');
const apiInstructors = require('./routes/api/instructors');
const apiDepartments = require('./routes/api/departments');
const apiSubjects = require('./routes/api/subjects');
const apiExams = require('./routes/api/exams');
const apiQuestions = require('./routes/api/questions');
const apiAnswers = require('./routes/api/answers');
const apiResults = require('./routes/api/results');
const departmentRoutes = require('./routes/departmentRoutes');
const examRoutes = require('./routes/examRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const questionRoutes = require('./routes/questionRoutes');
const answerRoutes = require('./routes/answerRoutes');
const resultRoutes = require('./routes/resultRoutes');

// Web Page Routes
app.use('/auth', authRoutes);
app.use('/admin', adminRoutes);
app.use('/instructor', instructorRoutes);
app.use('/student', studentRoutes);

// API Routes
// API-only routes (JSON endpoints)
app.use('/api/users', apiUsers);
app.use('/api/students', apiStudents);
app.use('/api/instructors', apiInstructors);
app.use('/api/departments', apiDepartments);
app.use('/api/subjects', apiSubjects);
app.use('/api/exams', apiExams);
app.use('/api/questions', apiQuestions);
app.use('/api/answers', apiAnswers);
app.use('/api/results', apiResults);

app.get('/', (req, res) => {
    res.render('auth/login');
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
