const dao = require("./dao");
const { signedIn, courseAccess, error } = require("../access");

module.exports = function QuizRoutes(app) {
  const list = "/api/courses/:courseId/quizzes";
  const detail = list + "/:quizId";

  async function access(req, write = false) {
    const course = await courseAccess(req.user, req.params.courseId, write);
    const faculty = req.user.role === "FACULTY" && course.createdBy === req.user._id;
    if (!faculty && req.user.role !== "STUDENT") throw error(403, "Quiz access requires a Student or the course owner.");
    return faculty;
  }

  async function load(req, write = false) {
    const faculty = await access(req, write);
    const quiz = await dao.Quiz.findOne({ _id: req.params.quizId, course: req.params.courseId }).select("+accessCode");
    if (!quiz || (!faculty && !quiz.published)) throw error(404, "Quiz not found.");
    return { faculty, quiz };
  }

  async function editableQuiz(req) {
    const { quiz } = await load(req, true);
    const preview = req.session.quizPreview;
    if (preview?.quiz === quiz._id && preview.active.expiresAt > Date.now()) {
      throw error(409, "End the preview before editing this quiz.");
    }
    return quiz;
  }

  function facultyDetails(quiz) {
    return { ...dao.summary(quiz), accessCode: quiz.accessCode, questions: quiz.questions, canManage: true };
  }

  app.get(list, signedIn, async (req, res) => {
    const faculty = await access(req);
    const filter = faculty ? {} : { published: true };
    const quizzes = await dao.Quiz.find({ course: req.params.courseId, ...filter });
    const progress = faculty ? [] : await dao.QuizProgress.find({
      student: req.user._id, quiz: { $in: quizzes.map(({ _id }) => _id) },
    });
    const latest = new Map(await Promise.all(progress.map(async (entry) => {
      const settled = await dao.settleExpired(entry);
      return [entry.quiz, settled.latest?.score];
    })));
    res.json({ canManage: faculty, quizzes: quizzes.map((quiz) => ({ ...dao.summary(quiz), latestScore: latest.get(quiz._id) })) });
  });

  app.post(list, signedIn, async (req, res) => {
    await access(req, true);
    const quiz = await dao.Quiz.create({ course: req.params.courseId });
    res.status(201).json(facultyDetails(quiz));
  });

  app.get(detail, signedIn, async (req, res) => {
    const { faculty, quiz } = await load(req);
    if (faculty) return res.json(facultyDetails(quiz));
    const progress = await dao.settleExpired(await dao.QuizProgress.findOne({ quiz: quiz._id, student: req.user._id }));
    const { _id, title, description, points, questionCount, due, available, until, availability, timeLimit } = dao.summary(quiz);
    res.json({
      _id, title, description, points, questionCount, due, available, until, availability, timeLimit,
      canManage: false,
      requiresCode: Boolean(quiz.accessCode),
      active: Boolean(progress?.active),
      remaining: Math.max(0, dao.attemptLimit(quiz) - (progress?.submitted ?? 0)),
      latest: dao.publicResult(progress?.latest, dao.correctAnswersVisible(quiz)),
    });
  });

  app.put(detail, signedIn, async (req, res) => {
    const quiz = await editableQuiz(req);
    res.json(facultyDetails(await dao.saveSettings(quiz, req.body)));
  });

  app.patch(detail + "/published", signedIn, async (req, res) => {
    const quiz = await editableQuiz(req);
    if (typeof req.body.published !== "boolean") throw error(400, "Choose a publication state.");
    quiz.published = req.body.published;
    await quiz.save();
    res.json(facultyDetails(quiz));
  });

  app.delete(detail, signedIn, async (req, res) => {
    const quiz = await editableQuiz(req);
    await quiz.deleteOne();
    await dao.QuizProgress.deleteMany({ quiz: quiz._id });
    res.sendStatus(204);
  });

  app.post(detail + "/questions", signedIn, async (req, res) => {
    const quiz = await editableQuiz(req);
    quiz.questions.push(dao.questionInput(req.body));
    await quiz.save();
    res.status(201).json(facultyDetails(quiz));
  });

  app.put(detail + "/questions/:questionId", signedIn, async (req, res) => {
    const quiz = await editableQuiz(req);
    const index = quiz.questions.findIndex(({ _id }) => _id === req.params.questionId);
    if (index < 0) throw error(404, "Question not found.");
    quiz.questions.set(index, { ...dao.questionInput(req.body), _id: req.params.questionId });
    await quiz.save();
    res.json(facultyDetails(quiz));
  });

  app.delete(detail + "/questions/:questionId", signedIn, async (req, res) => {
    const quiz = await editableQuiz(req);
    if (!quiz.questions.id(req.params.questionId)) throw error(404, "Question not found.");
    quiz.questions.pull(req.params.questionId);
    await quiz.save();
    res.json(facultyDetails(quiz));
  });

  app.post(detail + "/preview", signedIn, async (req, res) => {
    const { quiz } = await load(req, true);
    if (!quiz.questions.length) throw error(400, "Add a question before previewing.");
    req.session.quizPreview = { quiz: quiz._id, active: dao.start(quiz, true) };
    res.json(dao.publicAttempt(req.session.quizPreview.active));
  });

  app.delete(detail + "/preview", signedIn, async (req, res) => {
    const { quiz } = await load(req, true);
    if (req.session.quizPreview?.quiz === quiz._id) delete req.session.quizPreview;
    res.sendStatus(204);
  });

  app.patch(detail + "/preview/:attemptId", signedIn, async (req, res) => {
    const { quiz } = await load(req, true);
    const preview = req.session.quizPreview;
    if (preview?.quiz !== quiz._id || preview.active.id !== req.params.attemptId) throw error(404, "Start a new preview.");
    if (preview.active.expiresAt > Date.now()) dao.updateAttempt(preview.active, req.body);
    if (req.body.submit === true || preview.active.expiresAt <= Date.now()) {
      delete req.session.quizPreview;
      return res.json({ result: dao.publicResult(dao.grade(preview.active), true) });
    }
    res.json({ attempt: dao.publicAttempt(preview.active) });
  });

  app.post(detail + "/attempts", signedIn, async (req, res) => {
    const { faculty, quiz } = await load(req);
    if (faculty) throw error(403, "Faculty can use Preview.");
    const progress = await dao.settleExpired(await dao.progressFor(quiz._id, req.user._id));
    if (progress.active) return res.json(dao.publicAttempt(progress.active));
    if (dao.availability(quiz) !== "available") throw error(403, "This quiz is outside its availability window.");
    if (!quiz.questions.length) throw error(400, "This quiz has no questions.");
    if (progress.submitted >= dao.attemptLimit(quiz)) throw error(403, "You have no attempts remaining.");
    if (quiz.accessCode && req.body.accessCode !== quiz.accessCode) throw error(403, "Incorrect access code.");
    const saved = await dao.saveProgress(progress, { active: dao.start(quiz) });
    res.status(201).json(dao.publicAttempt(saved.active));
  });

  app.patch(detail + "/attempts/:attemptId", signedIn, async (req, res) => {
    const { faculty, quiz } = await load(req);
    if (faculty) throw error(403, "Faculty can use Preview.");
    const progress = await dao.QuizProgress.findOne({ quiz: quiz._id, student: req.user._id });
    if (!progress) throw error(404, "Attempt not found.");
    if (progress.active?.id !== req.params.attemptId) {
      if (req.body.submit === true && progress.latest?.id === req.params.attemptId) {
        return res.json({ result: dao.publicResult(progress.latest, dao.correctAnswersVisible(quiz)) });
      }
      throw error(409, "This attempt is no longer open.");
    }
    const active = progress.active;
    const expired = active.expiresAt <= Date.now();
    if (!expired) dao.updateAttempt(active, req.body);
    if (req.body.submit === true || expired) {
      const latest = dao.grade(active);
      await dao.saveProgress(progress, { active: null, latest, submitted: progress.submitted + 1 });
      return res.json({ result: dao.publicResult(latest, dao.correctAnswersVisible(quiz)) });
    }
    const saved = await dao.saveProgress(progress, { active });
    res.json({ attempt: dao.publicAttempt(saved.active) });
  });
};
