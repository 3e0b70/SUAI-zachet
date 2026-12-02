const materialForm = document.querySelector("#material-form");
const studyText = document.querySelector("#study-text");
const textCount = document.querySelector("#text-count");
const materialStatus = document.querySelector("#material-status");
const generateButton = document.querySelector("#generate");
const txtFile = document.querySelector("#txt-file");
const loadTxtButton = document.querySelector("#load-txt");
const previousButton = document.querySelector("#previous-question");
const nextButton = document.querySelector("#next-question");
const questionAnswers = document.querySelector("#question-answers");
const attemptPrefix = "zachet.attempt.v1.";
const attemptDate = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });

let questions = [];
let selectedAnswers = [];
let questionIndex = 0;
let errorEntries = [];
let errorIndex = 0;
let attemptFinished = false;
let quizTitle = "Тест по конспекту";
let reviewedAttempt = null;

function normalizeAnswerChoices(answers) {
    // Удаляем одинаковую разметку цитаты только перед словами во всех вариантах.
    const quotePrefix = /^(?:>\s*)+(?=[А-ЯЁа-яё]{2,}(?:\s|$)|[A-Za-z]{3,}(?:\s|$))/u;
    if (!answers.every(answer => quotePrefix.test(answer))) return answers;
    return answers.map(answer => answer.replace(quotePrefix, ""));
}

function renderStudyText(element, text) {
    // Убираем парные обратные кавычки Markdown, сохраняя текст и разделители LaTeX.
    element.textContent = text.replace(/(?<![\\`])`([^`\r\n]+)`(?!`)/gu, "$1");
    if (typeof window.renderMathInElement !== "function") return;
    element.classList.add("math-text");
    window.renderMathInElement(element, {
        delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "\\[", right: "\\]", display: true },
            { left: "\\(", right: "\\)", display: false },
            { left: "$", right: "$", display: false },
        ],
        trust: false,
        throwOnError: true,
        errorCallback: () => {},
        maxExpand: 256,
        maxSize: 20,
    });
}

function startTest() {
    attemptFinished = false;
    reviewedAttempt = null;
    nextButton.disabled = false;
    renderStudyText(document.querySelector("#test-title"), quizTitle);
    selectedAnswers = Array(questions.length).fill(null);
    questionIndex = 0;
    document.querySelector("#test-empty").hidden = true;
    document.querySelector("#test-content").hidden = false;
    document.querySelector("#review-empty").hidden = false;
    document.querySelector("#review-content").hidden = true;
    document.querySelector("#history-save-status").hidden = true;
    showQuestion();
    window.location.hash = "test";
}

function updateTextCount() {
    textCount.textContent = `${Array.from(studyText.value).length} / 20 000`;
}

studyText.addEventListener("input", updateTextCount);
loadTxtButton.addEventListener("click", () => txtFile.click());

txtFile.addEventListener("change", async () => {
    const file = txtFile.files[0];
    if (!file) return;

    try {
        if (!file.name.toLowerCase().endsWith(".txt") || file.size > 100 * 1024) {
            throw new Error("Выберите файл TXT размером до 100 КБ.");
        }
        const bytes = await file.arrayBuffer();
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        if (generateButton.disabled) return;
        studyText.value = text;
        updateTextCount();
        materialStatus.textContent = "Текст загружен.";
    } catch (error) {
        materialStatus.textContent = error instanceof TypeError
            ? "Не удалось прочитать файл как UTF-8."
            : error.message;
    } finally {
        txtFile.value = "";
    }
});

materialForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (generateButton.disabled) return;

    generateButton.disabled = true;
    studyText.disabled = true;
    loadTxtButton.disabled = true;
    materialStatus.textContent = "Составляем вопросы по конспекту…";
    try {
        const response = await fetch("/api/tests/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: studyText.value }),
        });
        const result = await response.json();
        if (!response.ok) {
            materialStatus.textContent = result.error || "Не удалось загрузить вопросы.";
            return;
        }
        if (!Array.isArray(result.questions) || !result.questions.length) {
            materialStatus.textContent = "Сервер не вернул вопросы. Попробуйте ещё раз.";
            return;
        }
        quizTitle = result.title?.trim() || "Тест по конспекту";
        questions = result.questions.map(question => ({
            ...question,
            answers: normalizeAnswerChoices(question.answers),
        }));
        startTest();
        studyText.value = "";
        txtFile.value = "";
        updateTextCount();
        materialStatus.textContent = "";
    } catch {
        materialStatus.textContent = "Не удалось получить вопросы. Проверьте связь с сайтом и попробуйте ещё раз.";
    } finally {
        generateButton.disabled = false;
        studyText.disabled = false;
        loadTxtButton.disabled = false;
    }
});

function showQuestion() {
    const question = questions[questionIndex];
    document.querySelector("#question-progress").textContent =
        `Вопрос ${questionIndex + 1} из ${questions.length}`;
    renderStudyText(document.querySelector("#question-text"), question.question);
    document.querySelector("#question-bar").style.setProperty(
        "--progress", `${100 * (questionIndex + 1) / questions.length}%`,
    );
    questionAnswers.replaceChildren();

    question.answers.forEach((answer, index) => {
        const item = document.createElement("li");
        const label = document.createElement("label");
        label.className = "answer";
        const input = document.createElement("input");
        input.type = "radio";
        input.name = "answer";
        input.checked = selectedAnswers[questionIndex] === index;
        label.classList.toggle("chosen", input.checked);
        input.addEventListener("change", () => {
            selectedAnswers[questionIndex] = index;
            questionAnswers.querySelectorAll("label").forEach((answerLabel) => {
                answerLabel.classList.toggle("chosen", answerLabel === label);
            });
        });
        const answerText = document.createElement("span");
        renderStudyText(answerText, answer);
        label.append(input, answerText);
        item.append(label);
        questionAnswers.append(item);
    });

    previousButton.disabled = questionIndex === 0;
    nextButton.textContent = questionIndex === questions.length - 1
        ? "Завершить тест"
        : "Следующий вопрос →";
}

previousButton.addEventListener("click", () => {
    if (attemptFinished || questionIndex === 0) return;
    questionIndex -= 1;
    showQuestion();
});

nextButton.addEventListener("click", () => {
    if (attemptFinished || !questions.length) return;
    if (questionIndex < questions.length - 1) {
        questionIndex += 1;
        showQuestion();
        return;
    }
    if (selectedAnswers.includes(null) &&
        !window.confirm("В тесте есть пропуски. Завершить попытку?")) return;

    attemptFinished = true;
    previousButton.disabled = true;
    nextButton.disabled = true;
    questionAnswers.querySelectorAll("input").forEach(input => { input.disabled = true; });
    const attempt = {
        title: quizTitle,
        titleKind: "topic",
        completedAt: Date.now(),
        correct: questions.filter((question, index) => selectedAnswers[index] === question.correct_answer).length,
        total: questions.length,
        questions,
        selectedAnswers: [...selectedAnswers],
    };
    showReview(attempt);
    saveAttempt(attempt);
    window.location.hash = "review";
});

function formatPercent(correct, total) {
    return (100 * correct / total).toLocaleString(
        "ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    );
}

function readAttempts() {
    try {
        const storage = window.localStorage;
        const attempts = [];
        for (let index = 0; index < storage.length; index += 1) {
            const key = storage.key(index);
            if (!key?.startsWith(attemptPrefix)) continue;
            try {
                const attempt = JSON.parse(storage.getItem(key));
                if (typeof attempt?.title === "string" && Number.isFinite(attempt.completedAt) &&
                    Number.isInteger(attempt.total) && attempt.total > 0 &&
                    Number.isInteger(attempt.correct) && attempt.correct >= 0 && attempt.correct <= attempt.total) {
                    attempts.push(attempt);
                }
            } catch {
                // Повреждённая запись не мешает показывать остальные результаты.
            }
        }
        return attempts.sort((first, second) => second.completedAt - first.completedAt);
    } catch {
        return null;
    }
}

function saveAttempt(attempt) {
    try {
        const id = window.crypto.getRandomValues(new Uint32Array(2)).join("-");
        window.localStorage.setItem(attemptPrefix + id, JSON.stringify(attempt));
    } catch {
        const status = document.querySelector("#history-save-status");
        status.textContent = "Браузер не смог сохранить эту попытку. Результат доступен на этой странице.";
        status.hidden = false;
        return;
    }
    renderHistory();
}

function hasReview(attempt) {
    const { questions, selectedAnswers, total } = attempt;
    if (!Array.isArray(questions) || questions.length !== total ||
        !Array.isArray(selectedAnswers) || selectedAnswers.length !== total) return false;

    return questions.every((question, index) => {
        const selected = selectedAnswers[index];
        return typeof question?.question === "string" && typeof question.explanation === "string" &&
            Array.isArray(question.answers) && question.answers.length === 4 &&
            question.answers.every(answer => typeof answer === "string") &&
            Number.isInteger(question.correct_answer) && question.correct_answer >= 0 && question.correct_answer < 4 &&
            (selected === null || (Number.isInteger(selected) && selected >= 0 && selected < 4));
    });
}

function renderAttempts(list, attempts, includeReview = false) {
    list.replaceChildren();
    list.hidden = attempts.length === 0;
    for (const attempt of attempts) {
        const item = document.createElement("li");
        item.className = "attempt";
        const description = document.createElement("div");
        const title = document.createElement("strong");
        const date = document.createElement("small");
        const score = document.createElement("span");
        renderStudyText(title, attempt.titleKind === "topic" ? attempt.title : "Тест по конспекту");
        date.textContent = attemptDate.format(attempt.completedAt);
        score.textContent = `${attempt.correct} из ${attempt.total} · ${formatPercent(attempt.correct, attempt.total)} %`;
        score.className = "attempt-result";
        description.append(title, date);
        item.append(description, score);
        if (includeReview) {
            const reviewButton = document.createElement("button");
            reviewButton.type = "button";
            reviewButton.className = "mock-button attempt-review";
            reviewButton.textContent = "Разобрать ошибки";
            reviewButton.disabled = !hasReview(attempt);
            if (reviewButton.disabled) {
                const note = document.createElement("small");
                note.textContent = "В этой записи сохранился только результат.";
                description.append(note);
            } else {
                reviewButton.addEventListener("click", () => {
                    showReview(attempt);
                    window.location.hash = "review";
                });
            }
            item.append(reviewButton);
        }
        list.append(item);
    }
}

function renderHistory() {
    const attempts = readAttempts();
    const historyEmpty = document.querySelector("#history-empty");
    const recentEmpty = document.querySelector("#recent-empty");
    historyEmpty.textContent = attempts === null ? "Хранилище браузера недоступно." : "Завершённых попыток пока нет.";
    recentEmpty.textContent = attempts === null ? "Хранилище браузера недоступно." : "Завершённые тесты появятся здесь.";
    historyEmpty.hidden = recentEmpty.hidden = Boolean(attempts?.length);
    renderAttempts(document.querySelector("#attempt-history"), attempts ?? [], true);
    renderAttempts(document.querySelector("#recent-attempts"), attempts?.slice(0, 3) ?? []);
}

function showReview(attempt) {
    reviewedAttempt = attempt;
    const { questions, selectedAnswers, correct, total } = attempt;
    document.querySelector("#history-save-status").hidden = true;
    errorEntries = [];
    errorIndex = 0;
    const reviewQuestions = document.querySelector("#review-questions");
    reviewQuestions.replaceChildren();

    questions.forEach((question, index) => {
        const selected = selectedAnswers[index];
        const entry = document.createElement("div");
        entry.className = "review-line";
        if (selected !== question.correct_answer) {
            errorEntries.push(entry);
            const status = document.createElement("span");
            status.className = "status";
            status.textContent = selected === null ? "Пропуск" : "Неверно";
            entry.append(status);
        }
        const heading = document.createElement("h3");
        renderStudyText(heading, question.question);
        entry.append(heading);
        const answer = selected === null ? "Пропуск" : question.answers[selected];
        for (const line of [
            `Ваш ответ: ${answer}`,
            `Правильный ответ: ${question.answers[question.correct_answer]}`,
            question.explanation,
        ]) {
            const paragraph = document.createElement("p");
            renderStudyText(paragraph, line);
            entry.append(paragraph);
        }
        reviewQuestions.append(entry);
    });

    document.querySelector("#score").textContent = `${correct} из ${total}`;
    const percentage = formatPercent(correct, total);
    document.querySelector("#percentage").textContent = `${percentage} % правильных ответов`;
    document.querySelector("#review-empty").hidden = true;
    document.querySelector("#review-content").hidden = false;
    updateErrorPager();
}

function updateErrorPager() {
    document.querySelector("#error-count").textContent = errorEntries.length
        ? `${errorIndex + 1} из ${errorEntries.length} ошибок`
        : "Ошибок нет";
    document.querySelector("#previous-error").disabled = errorIndex === 0;
    document.querySelector("#next-error").disabled = errorIndex >= errorEntries.length - 1;
}

function showError() {
    document.querySelector("#review-questions").childNodes.forEach((entry) => {
        entry.hidden = entry !== errorEntries[errorIndex];
    });
    updateErrorPager();
}

document.querySelector("#previous-error").addEventListener("click", () => {
    if (errorIndex > 0) errorIndex -= 1;
    showError();
});
document.querySelector("#next-error").addEventListener("click", () => {
    if (errorIndex < errorEntries.length - 1) errorIndex += 1;
    showError();
});
document.querySelector("#repeat-test").addEventListener("click", () => {
    if (!reviewedAttempt) return;
    questions = reviewedAttempt.questions;
    quizTitle = reviewedAttempt.title;
    startTest();
});
window.addEventListener("storage", event => {
    if (event.key === null || event.key.startsWith(attemptPrefix)) renderHistory();
});
renderHistory();
