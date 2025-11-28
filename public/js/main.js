// --- Answer Storage ---
const getSavedAnswers = (examId) => {
    const saved = localStorage.getItem(`exam_answers_${examId}`);
    return saved ? JSON.parse(saved) : {};
};

const saveAnswer = (examId, questionId, choice) => {
    const answers = getSavedAnswers(examId);
    answers[questionId] = choice;
    localStorage.setItem(`exam_answers_${examId}`, JSON.stringify(answers));
};


// --- Exam Timer ---
let timerInterval;
const startExamTimer = (durationInMinutes, displayElement, onTimerEnd) => {
    let timeRemaining = durationInMinutes * 60;

    const updateDisplay = () => {
        const minutes = Math.floor(timeRemaining / 60);
        const seconds = timeRemaining % 60;
        displayElement.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };

    updateDisplay(); // Initial display

    timerInterval = setInterval(() => {
        timeRemaining--;
        updateDisplay();
        if (timeRemaining <= 0) {
            clearInterval(timerInterval);
            onTimerEnd();
        }
    }, 1000);
};


// --- API Communication ---

const autoSaveAnswers = (examId, statusElement) => {
    const AUTOSAVE_INTERVAL = 60000; // 1 minute

    setInterval(async () => {
        const answers = getSavedAnswers(examId);
        const answersPayload = Object.keys(answers).map(key => ({
            question_id: parseInt(key, 10),
            selected_answer: answers[key]
        }));

        if (answersPayload.length === 0) return; // Don't save if no answers are selected

        try {
            const response = await fetch('/api/answers/autosave', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ answers: answersPayload })
            });

            if (response.ok) {
                const now = new Date();
                statusElement.textContent = `Last saved at ${now.toLocaleTimeString()}`;
            } else {
                 statusElement.textContent = 'Auto-save failed.';
            }
        } catch (err) {
            console.error('Auto-save error:', err);
            statusElement.textContent = 'Auto-save failed.';
        }
    }, AUTOSAVE_INTERVAL);
};


const submitExam = async (examId, studentId) => {
    clearInterval(timerInterval); // Stop the timer

    const answers = getSavedAnswers(examId);
    const answersPayload = Object.keys(answers).map(key => ({
        question_id: parseInt(key, 10),
        selected_answer: answers[key]
    }));

    try {
        // First, make sure all answers are submitted
        await fetch('/api/answers/submit_bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ answers: answersPayload })
        });
        
        // Then, trigger the result calculation
        await fetch('/api/results', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: studentId, exam_id: examId })
        });
        
        localStorage.removeItem(`exam_answers_${examId}`);
        alert('Exam submitted successfully!');
        window.location.href = '/student/scores'; // Redirect to scores page

    } catch (err) {
        console.error('Final submission error:', err);
        alert('There was an error submitting your exam. Please try again.');
    }
};
