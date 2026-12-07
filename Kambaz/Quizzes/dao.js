const { randomUUID, randomInt } = require("node:crypto");
const sanitize = require("sanitize-html");
const { Quiz, QuizProgress } = require("../Database/models");
const { error, pick } = require("../access");

const metadata = [
  "title", "description", "quizType", "assignmentGroup", "shuffleAnswers", "timeLimit",
  "multipleAttempts", "attemptLimit", "showCorrectAnswers", "accessCode",
  "oneQuestionAtATime", "webcamRequired", "lockQuestions", "due", "available", "until",
];

function richText(value) {
  if (typeof value !== "string") throw error(400, "Invalid rich text.");
  return sanitize(value, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "blockquote"],
    allowedAttributes: {},
  });
}

function points(questions) {
  return questions.reduce((sum, question) => sum + question.points, 0);
}

function availability(quiz, now = Date.now()) {
  if (quiz.until && now >= new Date(quiz.until).getTime()) return "closed";
  if (quiz.available && now < new Date(quiz.available).getTime()) return "upcoming";
  return "available";
}

function summary(quiz) {
  const { questions, accessCode, ...settings } = quiz.toObject();
  return { ...settings, points: points(questions), questionCount: questions.length, availability: availability(quiz) };
}

function questionInput(body) {
  const { type, title, prompt, points: score } = body;
  if (typeof title !== "string" || !title.trim() || typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 10000) {
    throw error(400, "Enter a title and a valid point value.");
  }
  const clean = richText(prompt);
  if (!sanitize(clean, { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;/g, " ").trim()) {
    throw error(400, "Enter the question text.");
  }
  const base = { type, title: title.trim(), prompt: clean, points: score };
  if (type === "TRUE_FALSE" && typeof body.correctBoolean === "boolean") {
    return { ...base, correctBoolean: body.correctBoolean };
  }
  if (type === "FILL_BLANK" && Array.isArray(body.acceptedAnswers)
      && body.acceptedAnswers.length && body.acceptedAnswers.every((value) => typeof value === "string" && value.trim())) {
    return { ...base, acceptedAnswers: body.acceptedAnswers.map((value) => value.trim()) };
  }
  if (type === "MULTIPLE_CHOICE" && Array.isArray(body.choices) && body.choices.length >= 2
      && body.choices.every((choice) => choice && typeof choice.id === "string" && typeof choice.text === "string" && choice.text.trim())
      && new Set(body.choices.map(({ id }) => id)).size === body.choices.length
      && body.choices.some(({ id }) => id === body.correctChoice)) {
    return { ...base, choices: body.choices.map(({ id, text }) => ({ id, text: text.trim() })), correctChoice: body.correctChoice };
  }
  throw error(400, "Provide valid answers for this question type.");
}

async function saveSettings(quiz, body) {
  const settings = pick(body, metadata);
  if ("title" in settings) {
    if (typeof settings.title !== "string" || !settings.title.trim()) throw error(400, "Enter a quiz title.");
    settings.title = settings.title.trim();
  }
  if ("description" in settings) settings.description = richText(settings.description);
  if ("accessCode" in settings && typeof settings.accessCode !== "string") throw error(400, "Enter a valid access code.");
  for (const field of ["available", "due", "until"]) {
    if (field in settings) settings[field] = settings[field] || null;
  }
  quiz.set(settings);
  if (quiz.available && quiz.until && quiz.available >= quiz.until) {
    throw error(400, "Available Until must be later than Available.");
  }
  if (!Number.isInteger(quiz.timeLimit) || !Number.isInteger(quiz.attemptLimit)) {
    throw error(400, "Use whole numbers for time and attempts.");
  }
  if (body.publish === true) quiz.published = true;
  return quiz.save();
}

function shuffle(choices) {
  const result = [...choices];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function start(quiz, preview = false) {
  const now = Date.now();
  const questions = quiz.questions.map((question) => {
    const row = question.toObject();
    if (quiz.shuffleAnswers) row.choices = shuffle(row.choices);
    return row;
  });
  const until = !preview && quiz.until ? new Date(quiz.until).getTime() : Infinity;
  return {
    id: randomUUID(),
    title: quiz.title,
    questions,
    answers: {},
    index: 0,
    startedAt: now,
    expiresAt: Math.min(now + quiz.timeLimit * 60000, until),
    oneQuestionAtATime: quiz.oneQuestionAtATime,
    lockQuestions: quiz.lockQuestions,
  };
}

function publicQuestion({ _id, title, prompt, points, type, choices }) {
  return { _id, title, prompt, points, type, choices: type === "MULTIPLE_CHOICE" ? choices : undefined };
}

function publicAttempt(active) {
  const { questions, ...fields } = active;
  return { ...fields, questions: questions.map(publicQuestion) };
}

function updateAttempt(active, body) {
  const { answers, index } = body;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw error(400, "Invalid answers.");
  const next = { ...active.answers };
  for (const [id, value] of Object.entries(answers)) {
    const position = active.questions.findIndex((question) => question._id === id);
    const question = active.questions[position];
    if (!question) throw error(400, "Unknown question.");
    if (active.oneQuestionAtATime && active.lockQuestions && position < active.index) {
      if (next[id] !== value) throw error(409, "This answer is locked.");
      continue;
    }
    if (active.oneQuestionAtATime && active.lockQuestions && position > active.index) {
      throw error(409, "Answer the current question first.");
    }
    const valid = question.type === "TRUE_FALSE" ? typeof value === "boolean"
      : question.type === "MULTIPLE_CHOICE" ? question.choices.some((choice) => choice.id === value)
      : typeof value === "string" && value.length <= 4000;
    if (!valid) throw error(400, "Invalid answer.");
    next[id] = value;
  }
  if (active.oneQuestionAtATime && index !== undefined) {
    if (!Number.isInteger(index) || index < 0 || index >= active.questions.length) throw error(400, "Invalid question position.");
    if (active.lockQuestions && (index < active.index || index > active.index + 1)) throw error(409, "This question is locked.");
    active.index = index;
  }
  active.answers = next;
}

function grade(active) {
  const items = active.questions.map((question) => {
    const answer = active.answers[question._id];
    const expected = question.type === "TRUE_FALSE" ? question.correctBoolean
      : question.type === "MULTIPLE_CHOICE" ? question.correctChoice : question.acceptedAnswers;
    const correct = question.type === "FILL_BLANK"
      ? typeof answer === "string" && expected.some((value) => value.toLowerCase() === answer.trim().toLowerCase())
      : answer === expected;
    return { question: publicQuestion(question), answer, correct, expected };
  });
  return {
    id: active.id,
    startedAt: active.startedAt,
    submittedAt: Date.now(),
    score: items.reduce((sum, item) => sum + (item.correct ? item.question.points : 0), 0),
    points: points(active.questions),
    items,
  };
}

function publicResult(result, showAnswers) {
  if (!result) return null;
  return { ...result, items: result.items.map(({ expected, ...item }) => showAnswers ? { ...item, expected } : item) };
}

function attemptLimit(quiz) {
  return quiz.multipleAttempts ? quiz.attemptLimit : 1;
}

function correctAnswersVisible(quiz) {
  return quiz.showCorrectAnswers === "afterSubmit"
    || (quiz.showCorrectAnswers === "afterClose" && availability(quiz) === "closed");
}

// One progress document per student and quiz keeps the attempt limit and latest result in one atomic write.
async function progressFor(quiz, student) {
  const filter = { quiz, student };
  try {
    return await QuizProgress.findOneAndUpdate(filter, { $setOnInsert: filter }, { upsert: true, returnDocument: "after" });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return QuizProgress.findOne(filter);
  }
}

async function saveProgress(progress, fields) {
  const updated = await QuizProgress.findOneAndUpdate(
    { _id: progress._id, revision: progress.revision },
    { $set: fields, $inc: { revision: 1 } },
    { returnDocument: "after" },
  );
  if (!updated) throw error(409, "This attempt changed in another request. Reload and try again.");
  return updated;
}

async function settleExpired(progress) {
  if (!progress?.active || progress.active.expiresAt > Date.now()) return progress;
  return saveProgress(progress, {
    active: null, latest: grade(progress.active), submitted: progress.submitted + 1,
  });
}

module.exports = {
  Quiz, QuizProgress, summary, availability, questionInput, saveSettings,
  start, publicAttempt, updateAttempt, grade, publicResult, correctAnswersVisible,
  attemptLimit, progressFor, saveProgress, settleExpired,
};
