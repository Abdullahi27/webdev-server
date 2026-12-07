const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const mongoose = require("mongoose");
const models = require("../Kambaz/Database/models");

const uri = process.env.KAMBAZ_TEST_MONGO;
const port = 4197;
const base = `http://127.0.0.1:${port}`;
const marker = `quizzes-test-${randomUUID()}`;
const password = randomUUID();

function client() {
  let cookie = "";
  return async function request(path, method = "GET", body, status = 200) {
    const response = await fetch(base + path, {
      method,
      headers: { Cookie: cookie, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const next = response.headers.get("set-cookie");
    if (next) cookie = next.split(";")[0];
    assert.equal(response.status, status, `${method} ${path}`);
    return response.headers.get("content-type")?.includes("json") ? response.json() : undefined;
  };
}

async function stop(server) {
  if (server && server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, "exit");
  }
}

test("startup and seed reject the A6 database before connecting", () => {
  const env = {
    ...process.env,
    DATABASE_CONNECTION_STRING: "mongodb://127.0.0.1:1/kambaz",
    NODE_ENV: "test",
    SERVER_ENV: "development",
  };
  for (const file of ["server.js", "Kambaz/Database/seed.js"]) {
    const result = spawnSync(process.execPath, [file], { env, encoding: "utf8", timeout: 4000 });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /explicitly target kambaz_final/);
  }
});

test("quiz workflow and A6 regression on isolated MongoDB", { skip: !uri && "Set KAMBAZ_TEST_MONGO to a disposable loopback kambaz_final database." }, async (t) => {
  assert.match(uri, /^mongodb:\/\/127\.0\.0\.1:\d+\/kambaz_final$/);
  let server;
  const courseIds = [];
  const quizIds = [];
  const todoIds = [];
  t.after(async () => {
    await stop(server);
    await mongoose.connect(uri);
    try {
      await Promise.all([
        models.QuizProgress.deleteMany({ quiz: { $in: quizIds } }),
        models.Quiz.deleteMany({ _id: { $in: quizIds } }),
        models.Enrollment.deleteMany({ course: { $in: courseIds } }),
        models.Module.deleteMany({ course: { $in: courseIds } }),
        models.Assignment.deleteMany({ course: { $in: courseIds } }),
        models.Course.deleteMany({ _id: { $in: courseIds } }),
        models.Todo.deleteMany({ _id: { $in: todoIds } }),
        models.User.deleteMany({ username: { $in: ["faculty", "other", "student", "second"].map((name) => `${marker}-${name}`) } }),
      ]);
    } finally {
      await mongoose.disconnect();
    }
  });
  async function start() {
    server = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, DATABASE_CONNECTION_STRING: uri, NODE_ENV: "test", SERVER_ENV: "development", PORT: String(port) },
      stdio: "inherit",
    });
    for (let i = 0; i < 100; i++) {
      const status = await fetch(base + "/lab6/status").then((r) => r.json()).catch(() => null);
      if (status?.mongo) return;
      assert.equal(server.exitCode, null);
      await delay(75);
    }
    throw new Error("Local test API did not start.");
  }
  await start();

  const guest = client();
  const owner = client();
  const other = client();
  const student = client();
  const second = client();
  async function signup(browser, name, role) {
    return browser("/api/users/signup", "POST", { username: `${marker}-${name}`, password, role });
  }
  const faculty = await signup(owner, "faculty", "FACULTY");
  await signup(other, "other", "FACULTY");
  const learner = await signup(student, "student", "STUDENT");
  await signup(second, "second", "STUDENT");
  assert.equal((await owner("/api/users/profile"))._id, faculty._id);
  assert.equal((await student("/api/users/profile"))._id, learner._id);
  assert.ok(!("password" in faculty));
  await guest("/api/users/signup", "POST", { username: marker, password, role: "ADMIN" }, 400);
  await guest("/api/courses", "GET", undefined, 401);
  await student("/api/users/" + faculty._id, "PUT", { role: "STUDENT" }, 403);
  await student("/api/users/" + learner._id, "PUT", { role: "ADMIN", firstName: "Updated" });
  assert.equal((await student("/api/users/profile")).role, "STUDENT");

  const course = await owner("/api/users/current/courses", "POST", { name: marker }, 201);
  const separate = await other("/api/courses", "POST", { name: marker + "-other" }, 201);
  courseIds.push(course._id, separate._id);
  const coursePath = "/api/courses/" + course._id;
  const quizzes = coursePath + "/quizzes";
  assert.equal(course.createdBy, faculty._id);
  assert.deepEqual((await owner("/api/users/current/courses")).map((item) => item._id), [course._id]);
  assert.deepEqual(await student("/api/users/current/courses"), []);
  assert.ok((await student("/api/courses")).some((item) => item._id === course._id));
  await student(coursePath, "GET", undefined, 403);
  await student("/api/users/current/courses/" + course._id, "POST");
  await second("/api/users/current/courses/" + course._id, "POST");
  await student("/api/users/" + faculty._id + "/courses/" + separate._id, "POST", undefined, 403);
  assert.deepEqual((await student("/api/users/current/courses")).map((item) => item._id), [course._id]);

  const mod = await owner(coursePath + "/modules", "POST", { name: "Test module", lessons: [{ name: "Existing lesson" }] }, 201);
  assert.equal((await student(coursePath + "/modules"))[0].lessons[0].name, "Existing lesson");
  await student("/api/modules/" + mod._id, "PUT", { name: "Denied" }, 403);
  await other("/api/modules/" + mod._id, "DELETE", undefined, 403);
  const assignment = await owner(coursePath + "/assignments", "POST", { title: "Test assignment", until: "2026-12-12" }, 201);
  assert.equal((await student(coursePath + "/assignments"))[0].until, "2026-12-12");
  await owner("/api/assignments/" + assignment._id, "PUT", { points: 20 });
  await owner("/api/assignments/" + assignment._id, "DELETE", undefined, 204);
  await owner("/api/modules/" + mod._id, "DELETE", undefined, 204);
  const todo = await guest("/lab6/todos", "POST", { title: marker }, 201);
  todoIds.push(todo._id);
  await guest("/lab6/todos/" + todo._id, "PUT", { completed: true });
  assert.ok((await guest("/lab6/todos?completed=true")).some(({ _id }) => _id === todo._id));
  await guest("/lab6/todos/" + todo._id, "DELETE", undefined, 204);
  await guest("/lab5/welcome");

  assert.deepEqual((await owner(quizzes)).quizzes, []);
  await student(quizzes, "POST", {}, 403);
  let quiz = await owner(quizzes, "POST", {}, 201);
  const id = quiz._id;
  quizIds.push(id);
  const detail = quizzes + "/" + id;
  assert.equal(quiz.title, "New Quiz");
  assert.deepEqual(
    [quiz.quizType, quiz.assignmentGroup, quiz.published, quiz.shuffleAnswers, quiz.timeLimit, quiz.multipleAttempts,
      quiz.attemptLimit, quiz.accessCode, quiz.oneQuestionAtATime, quiz.webcamRequired, quiz.lockQuestions],
    ["Graded Quiz", "Quizzes", false, true, 20, false, 1, "", true, false, false],
  );
  assert.deepEqual((await other("/api/courses/" + separate._id + "/quizzes")).quizzes, []);
  assert.deepEqual((await student(quizzes)).quizzes, []);
  await student(detail, "GET", undefined, 404);
  await student(detail, "PUT", { title: "Denied" }, 403);
  await student(detail, "DELETE", undefined, 403);
  await other(detail, "PUT", { title: "Denied" }, 403);
  await student(detail + "/preview", "POST", {}, 403);
  await student(detail + "/published", "PATCH", { published: true }, 403);

  for (const question of [
    { title: "Pick", prompt: "<b>Pick one</b>", type: "MULTIPLE_CHOICE", points: 2,
      choices: [{ id: "a", text: "Apple" }, { id: "b", text: "Pear" }], correctChoice: "a" },
    { title: "Verify", prompt: "<p>True?</p>", type: "TRUE_FALSE", points: 3, correctBoolean: true },
    { title: "Fill", prompt: "<i>Color</i>", type: "FILL_BLANK", points: 5, acceptedAnswers: ["blue", "azure"] },
  ]) {
    quiz = await owner(detail + "/questions", "POST", question, 201);
  }
  assert.equal(quiz.points, 10);
  const [pick, verify, fill] = quiz.questions;
  quiz = await owner(detail + "/questions/" + fill._id, "PUT", { ...fill, title: "Fill the Blank" });
  assert.equal(quiz.questions[2].title, "Fill the Blank");

  const preview = await owner(detail + "/preview", "POST", {});
  assert.ok(!JSON.stringify(preview).includes("acceptedAnswers"));
  const previewURL = detail + "/preview/" + preview.id;
  await owner(detail, "PUT", { title: "Denied while previewing" }, 409);
  await owner(detail + "/questions/" + fill._id, "PUT", fill, 409);
  await owner(previewURL, "PATCH", { answers: { [pick._id]: "a" }, index: 1 });
  await owner(previewURL, "PATCH", { answers: { [verify._id]: false }, index: 2 });
  const reviewed = await owner(previewURL, "PATCH", { answers: { [fill._id]: "AZURE" }, submit: true });
  assert.equal(reviewed.result.score, 7);
  assert.equal(reviewed.result.items[1].correct, false);
  assert.equal(reviewed.result.items[1].expected, true);
  await owner(detail + "/preview", "POST", {});
  await owner(detail + "/preview", "DELETE", undefined, 204);

  quiz = await owner(detail, "PUT", {
    title: "Final Test", description: "<p>Directions</p><script>alert(1)</script>", quizType: "Practice Quiz",
    assignmentGroup: "Exams", shuffleAnswers: false, timeLimit: 5, multipleAttempts: true, attemptLimit: 2,
    showCorrectAnswers: "never", accessCode: "test-code", oneQuestionAtATime: true, webcamRequired: true,
    lockQuestions: true, due: new Date(Date.now() + 3600000), available: new Date(Date.now() + 1800000),
    until: new Date(Date.now() + 7200000), publish: true,
  });
  assert.equal(quiz.description, "<p>Directions</p>");
  assert.equal(quiz.webcamRequired, true);
  assert.equal((await student(detail)).availability, "upcoming");
  await student(detail + "/attempts", "POST", { accessCode: "test-code" }, 403);
  await owner(detail, "PUT", { available: new Date(Date.now() - 30000) });
  const savedSettings = await owner(detail);
  const visible = await student(detail);
  assert.equal(visible.requiresCode, true);
  assert.equal(visible.remaining, 2);
  assert.ok(!("accessCode" in visible) && !("questions" in visible));
  await student(detail + "/attempts", "POST", { accessCode: "wrong" }, 403);

  const attempt = await student(detail + "/attempts", "POST", { accessCode: "test-code" }, 201);
  const same = await student(detail + "/attempts", "POST", {});
  assert.equal(attempt.id, same.id);
  assert.ok(!/acceptedAnswers|correctChoice|correctBoolean|test-code/.test(JSON.stringify(attempt)));
  const attemptURL = detail + "/attempts/" + attempt.id;
  await second(attemptURL, "PATCH", { answers: {}, submit: true }, 404);
  await student(attemptURL, "PATCH", { answers: { [verify._id]: true }, index: 2 }, 409);
  await student(attemptURL, "PATCH", { answers: { [pick._id]: "a" }, index: 1 });
  await student(attemptURL, "PATCH", { answers: { [pick._id]: "b" }, index: 1 }, 409);
  await student(attemptURL, "PATCH", { answers: { [verify._id]: true }, index: 2 });
  let result = (await student(attemptURL, "PATCH", { answers: { [fill._id]: "BLUE" }, submit: true })).result;
  assert.equal(result.score, 10);
  assert.ok(result.items.every((item) => item.correct && !("expected" in item)));
  await student(attemptURL, "PATCH", { answers: { [fill._id]: "wrong" } }, 409);
  assert.equal((await student(attemptURL, "PATCH", { answers: {}, submit: true })).result.score, 10);
  const retry = await student(detail + "/attempts", "POST", { accessCode: "test-code" }, 201);
  result = (await student(detail + "/attempts/" + retry.id, "PATCH", { answers: { [pick._id]: "b" }, submit: true })).result;
  assert.equal(result.score, 0);
  await student(detail + "/attempts", "POST", { accessCode: "test-code" }, 403);
  assert.equal((await student(quizzes)).quizzes[0].latestScore, 0);
  assert.equal((await second(detail)).latest, null);
  const secondAttempt = await second(detail + "/attempts", "POST", { accessCode: "test-code" }, 201);
  const secondResult = await second(detail + "/attempts/" + secondAttempt.id, "PATCH", { answers: { [pick._id]: "a" }, submit: true });
  assert.equal(secondResult.result.score, 2);

  await stop(server);
  await start();
  await student("/api/users/signin", "POST", { username: learner.username, password });
  await owner("/api/users/signin", "POST", { username: faculty.username, password });
  const reopened = await owner(detail);
  for (const key of [
    "title", "description", "quizType", "assignmentGroup", "shuffleAnswers",
    "timeLimit", "multipleAttempts", "attemptLimit", "showCorrectAnswers",
    "accessCode", "oneQuestionAtATime", "webcamRequired", "lockQuestions",
    "due", "available", "until", "published", "questionCount", "points", "questions",
  ]) {
    assert.deepEqual(reopened[key], savedSettings[key], key + " persisted after Express restart");
  }
  await second("/api/users/signin", "POST", { username: marker + "-second", password });
  assert.equal((await second(detail)).latest.score, 2);
  assert.equal((await student(detail)).latest.id, retry.id);
  assert.equal((await student(detail)).latest.score, 0);
  await owner(detail, "PUT", { showCorrectAnswers: "afterClose", until: new Date(Date.now() - 1000) });
  const closed = await student(detail);
  assert.equal(closed.availability, "closed");
  assert.equal(closed.latest.items[0].expected, "a");
  await owner(detail + "/published", "PATCH", { published: false });
  await student(detail, "GET", undefined, 404);
  await owner(detail, "DELETE", undefined, 204);
  assert.deepEqual((await owner(quizzes)).quizzes, []);
  const timed = await owner(quizzes, "POST", {}, 201);
  quizIds.push(timed._id);
  const timedPath = quizzes + "/" + timed._id;
  await owner(timedPath + "/questions", "POST", { title: "Timed", prompt: "<p>True?</p>", points: 1, type: "TRUE_FALSE", correctBoolean: true }, 201);
  await owner(timedPath, "PUT", { publish: true, until: new Date(Date.now() + 1500) });
  const timedAttempt = await student(timedPath + "/attempts", "POST", {}, 201);
  await student(timedPath + "/attempts/" + timedAttempt.id, "PATCH", {
    answers: { [((await owner(timedPath)).questions[0])._id]: true },
  });
  await delay(Math.max(0, timedAttempt.expiresAt - Date.now()) + 75);
  const timedDetails = await student(timedPath);
  assert.equal(timedDetails.latest.score, 1);
  assert.equal(timedDetails.availability, "closed");
  assert.equal(timedDetails.remaining, 0);
  await owner(timedPath, "DELETE", undefined, 204);
  await student("/api/users/current/courses/" + course._id, "DELETE", undefined, 204);
  await student(coursePath, "GET", undefined, 403);
  await owner(coursePath, "DELETE", undefined, 204);
  assert.deepEqual(await owner("/api/users/current/enrollments"), []);
  await student("/api/users/signout", "POST");
  await student("/api/users/profile", "GET", undefined, 401);
});
