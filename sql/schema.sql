-- Create the database
CREATE DATABASE IF NOT EXISTS online_exam_ustp_db;

-- Use the created database
USE online_exam_ustp_db;

-- Table: users
CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL, -- In a real application, this should be a hashed password
    role ENUM('student', 'instructor', 'head') NOT NULL
);

-- Table: departments
CREATE TABLE IF NOT EXISTS departments (
    department_id INT AUTO_INCREMENT PRIMARY KEY,
    department_name VARCHAR(255) NOT NULL UNIQUE
);

-- Table: instructors
CREATE TABLE IF NOT EXISTS instructors (
    instructor_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    department_id INT,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- Table: subjects
CREATE TABLE IF NOT EXISTS subjects (
    subject_id INT AUTO_INCREMENT PRIMARY KEY,
    subject_name VARCHAR(255) NOT NULL UNIQUE,
    department_id INT,
    FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL
);

-- Table: students
CREATE TABLE IF NOT EXISTS students (
    student_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    course VARCHAR(255),
    year_level INT,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- Table: exam_sets
CREATE TABLE IF NOT EXISTS exam_sets (
    exam_id INT AUTO_INCREMENT PRIMARY KEY,
    instructor_id INT NOT NULL,
    subject_id INT,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    time_limit INT NOT NULL DEFAULT 60, -- Time limit in minutes
    status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
    start_date DATETIME,
    end_date DATETIME,
    randomize_questions BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (instructor_id) REFERENCES instructors(instructor_id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(subject_id) ON DELETE SET NULL
);

-- Table: questions
CREATE TABLE IF NOT EXISTS questions (
    question_id INT AUTO_INCREMENT PRIMARY KEY,
    exam_id INT NOT NULL,
    question_text TEXT NOT NULL,
    choice_a VARCHAR(255) NOT NULL,
    choice_b VARCHAR(255) NOT NULL,
    choice_c VARCHAR(255) NOT NULL,
    choice_d VARCHAR(255) NOT NULL,
    correct_answer CHAR(1) NOT NULL,
    FOREIGN KEY (exam_id) REFERENCES exam_sets(exam_id) ON DELETE CASCADE
);

-- Table: student_answers
CREATE TABLE IF NOT EXISTS student_answers (
    answer_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    question_id INT NOT NULL,
    selected_answer CHAR(1) NOT NULL,
    UNIQUE KEY (student_id, question_id), -- Ensures a student can only answer a question once
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES questions(question_id) ON DELETE CASCADE
);

-- Table: exam_results
CREATE TABLE IF NOT EXISTS exam_results (
    result_id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    exam_id INT NOT NULL,
    score INT NOT NULL,
    submission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE,
    FOREIGN KEY (exam_id) REFERENCES exam_sets(exam_id) ON DELETE CASCADE
);


-- --- SAMPLE DATA ---

-- Sample Departments
INSERT INTO departments (department_name) VALUES
('College of Information Technology and Computing'),
('College of Engineering and Architecture'),
('College of Arts and Sciences');

-- Sample Users & Roles
-- Passwords are hashed with bcrypt. The plain text for all is 'password'.
INSERT INTO users (username, password, role) VALUES
('admin_head', '$2b$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'head'),
('john_doe_instructor', '$2b$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'instructor'),
('jane_smith_student', '$2b$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'student'),
('mike_davis_instructor', '$2b$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'instructor'),
('emily_white_student', '$2b$10$vI8aWBnW3fID.ZQ4/zo1G.q1lRps.9cGLcZEiGDMVr5yUP1KUOYTa', 'student');

-- Sample Instructors
-- Connects users to departments
INSERT INTO instructors (user_id, department_id) VALUES
(2, 1), -- John Doe is in CITC
(4, 2); -- Mike Davis is in CEA

-- Sample Students
INSERT INTO students (user_id, course, year_level) VALUES
(3, 'BS in Information Technology', 2), -- Jane Smith
(5, 'BS in Computer Engineering', 3);   -- Emily White

-- Sample Subjects
INSERT INTO subjects (subject_name, department_id) VALUES
('Introduction to Programming', 1),
('Data Structures and Algorithms', 1),
('Electrical Circuits I', 2),
('Calculus I', 3);

-- Sample Exam Sets created by instructors
INSERT INTO exam_sets (instructor_id, subject_id, title, description, status) VALUES
(1, 1, 'CITC 101: Introduction to Programming', 'A final exam covering basic programming concepts.', 'published'),
(2, 3, 'ENGR 205: Advanced Circuits', 'Midterm exam for advanced electrical circuits.', 'draft');

-- Sample Questions for Exam 1 (Intro to Programming)
INSERT INTO questions (exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer) VALUES
(1, 'What does HTML stand for?', 'Hyper Text Markup Language', 'High Tech Modern Language', 'Hyperlink and Text Markup Language', 'Home Tool Markup Language', 'A'),
(1, 'Which of the following is a programming language?', 'HTML', 'CSS', 'JavaScript', 'XML', 'C'),
(1, 'What is the result of 2 + 2?', '3', '4', '5', '22', 'B');

-- Sample Questions for Exam 2 (Advanced Circuits)
INSERT INTO questions (exam_id, question_text, choice_a, choice_b, choice_c, choice_d, correct_answer) VALUES
(2, 'What is Ohm\'s Law?', 'V=IR', 'P=VI', 'V=I/R', 'I=V/R', 'A'),
(2, 'What is the unit of capacitance?', 'Henry', 'Ohm', 'Farad', 'Tesla', 'C');

-- Sample Student Answers for Jane Smith (Student ID 1) on Exam 1
INSERT INTO student_answers (student_id, question_id, selected_answer) VALUES
(1, 1, 'A'), -- Correct
(1, 2, 'C'), -- Correct
(1, 3, 'C'); -- Incorrect

-- Sample Exam Result for Jane Smith on Exam 1
-- Score would be calculated by the application logic (e.g., 2 out of 3)
INSERT INTO exam_results (student_id, exam_id, score) VALUES
(1, 1, 67); -- Score as a percentage