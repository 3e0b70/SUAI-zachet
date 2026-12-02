const materialForm = document.querySelector("#material-form");
const studyText = document.querySelector("#study-text");
const textCount = document.querySelector("#text-count");
const materialStatus = document.querySelector("#material-status");
const generateButton = document.querySelector("#generate");
const txtFile = document.querySelector("#txt-file");
const previousButton = document.querySelector("#previous-question");
const nextButton = document.querySelector("#next-question");
const questionAnswers = document.querySelector("#question-answers");

let questions = [];
let selectedAnswers = [];
let questionIndex = 0;
let errorEntries = [];
let errorIndex = 0;

function startTest() {
    selectedAnswers = Array(questions.length).fill(null);
    questionIndex = 0;
    document.querySelector("#test-empty").hidden = true;
    document.querySelector("#test-content").hidden = false;
    document.querySelector("#review-empty").hidden = false;
    document.querySelector("#review-content").hidden = true;
    showQuestion();
    window.location.hash = "test";
}

function updateTextCount() {
    textCount.textContent = `${Array.from(studyText.value).length} / 20 000`;
}

studyText.addEventListener("input", updateTextCount);
document.querySelector("#load-txt").addEventListener("click", () => txtFile.click());

txtFile.addEventListener("change", async () => {
    const file = txtFile.files[0];
    if (!file) return;

    try {
        if (!file.name.toLowerCase().endsWith(".txt") || file.size > 100 * 1024) {
            throw new Error("Выберите файл TXT размером до 100 КБ.");
        }
        const bytes = await file.arrayBuffer();
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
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
    materialStatus.textContent = "Загружаем вопросы…";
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
        questions = result.questions;
        startTest();
        materialStatus.textContent = "Демонстрационный тест готов.";
        window.location.hash = "test";
    } catch {
        materialStatus.textContent = "Не удалось получить вопросы. Проверьте, запущен ли Flask.";
    } finally {
        generateButton.disabled = false;
    }
});

function showQuestion() {
    const question = questions[questionIndex];
    document.querySelector("#question-progress").textContent =
        `Вопрос ${questionIndex + 1} из ${questions.length}`;
    document.querySelector("#question-text").textContent = question.question;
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
        label.append(input, answer);
        item.append(label);
        questionAnswers.append(item);
    });

    previousButton.disabled = questionIndex === 0;
    nextButton.textContent = questionIndex === questions.length - 1
        ? "Завершить тест"
        : "Следующий вопрос →";
}

previousButton.addEventListener("click", () => {
    questionIndex -= 1;
    showQuestion();
});

nextButton.addEventListener("click", () => {
    if (questionIndex < questions.length - 1) {
        questionIndex += 1;
        showQuestion();
        return;
    }
    if (selectedAnswers.includes(null) &&
        !window.confirm("В тесте есть пропуски. Завершить попытку?")) return;

    showReview();
    window.location.hash = "review";
});

function showReview() {
    let correctCount = 0;
    errorEntries = [];
    errorIndex = 0;
    const reviewQuestions = document.querySelector("#review-questions");
    reviewQuestions.replaceChildren();

    questions.forEach((question, index) => {
        const selected = selectedAnswers[index];
        if (selected === question.correct_answer) correctCount += 1;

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
        heading.textContent = question.question;
        entry.append(heading);
        const answer = selected === null ? "Пропуск" : question.answers[selected];
        for (const line of [
            `Ваш ответ: ${answer}`,
            `Правильный ответ: ${question.answers[question.correct_answer]}`,
            question.explanation,
        ]) {
            const paragraph = document.createElement("p");
            paragraph.textContent = line;
            entry.append(paragraph);
        }
        reviewQuestions.append(entry);
    });

    document.querySelector("#score").textContent = `${correctCount} из ${questions.length}`;
    const percentage = (100 * correctCount / questions.length).toLocaleString(
        "ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 },
    );
    document.querySelector("#percentage").textContent = `${percentage} % правильных ответов`;
    document.querySelector("#review-empty").hidden = true;
    document.querySelector("#review-content").hidden = false;
    document.querySelector("#review-errors").disabled = errorEntries.length === 0;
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

document.querySelector("#review-errors").addEventListener("click", () => {
    errorIndex = 0;
    showError();
});
document.querySelector("#previous-error").addEventListener("click", () => {
    if (errorIndex > 0) errorIndex -= 1;
    showError();
});
document.querySelector("#next-error").addEventListener("click", () => {
    if (errorIndex < errorEntries.length - 1) errorIndex += 1;
    showError();
});
document.querySelector("#repeat-test").addEventListener("click", startTest);
