const mongoose = require("mongoose");
const { v4: uuid } = require("uuid");

function model(name, collection, fields, index) {
  const schema = new mongoose.Schema(
    { _id: { type: String, default: uuid }, ...fields },
    { collection, versionKey: false, bufferCommands: false }
  );
  if (index) schema.index(index, { unique: true });
  return mongoose.model(name, schema);
}

exports.User = model("User", "users", {
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  firstName: String, lastName: String, email: String,
  role: { type: String, enum: ["STUDENT", "FACULTY", "ADMIN", "TA", "USER"], default: "STUDENT" },
  loginId: String, section: String, lastActivity: String, totalActivity: String,
});

exports.Course = model("Course", "courses", {
  name: { type: String, required: true },
  number: String, startDate: String, endDate: String, department: String,
  credits: Number, description: String, image: { type: String, default: "/images/reactjs.png" },
  term: String,
  createdBy: { type: String, ref: "User", index: true },
});

const courseRef = { type: String, ref: "Course", required: true, index: true };
exports.Module = model("Module", "modules", {
  name: { type: String, required: true }, description: String,
  course: courseRef, lessons: [mongoose.Schema.Types.Mixed],
});
exports.Assignment = model("Assignment", "assignments", {
  title: { type: String, required: true }, course: courseRef,
  description: String, points: Number, due: String, available: String, until: String,
});
exports.Enrollment = model("Enrollment", "enrollments", {
  user: { type: String, ref: "User", required: true },
  course: courseRef,
}, { user: 1, course: 1 });
exports.Todo = model("Todo", "todos", {
  title: { type: String, required: true, trim: true },
  description: String, completed: { type: Boolean, default: false },
});

const question = new mongoose.Schema({
  _id: { type: String, default: uuid },
  type: { type: String, enum: ["MULTIPLE_CHOICE", "TRUE_FALSE", "FILL_BLANK"], required: true },
  title: { type: String, required: true },
  prompt: { type: String, required: true },
  points: { type: Number, required: true, min: 0 },
  choices: [{ _id: false, id: String, text: String }],
  correctChoice: String,
  correctBoolean: Boolean,
  acceptedAnswers: [String],
});

exports.Quiz = model("Quiz", "quizzes", {
  course: courseRef,
  title: { type: String, default: "New Quiz", required: true },
  description: { type: String, default: "" },
  quizType: { type: String, enum: ["Graded Quiz", "Practice Quiz", "Graded Survey", "Ungraded Survey"], default: "Graded Quiz" },
  assignmentGroup: { type: String, enum: ["Quizzes", "Exams", "Assignments", "Project"], default: "Quizzes" },
  published: { type: Boolean, default: false },
  shuffleAnswers: { type: Boolean, default: true },
  timeLimit: { type: Number, default: 20, min: 1, max: 1440 },
  multipleAttempts: { type: Boolean, default: false },
  attemptLimit: { type: Number, default: 1, min: 1, max: 100 },
  showCorrectAnswers: { type: String, enum: ["never", "afterSubmit", "afterClose"], default: "afterSubmit" },
  accessCode: { type: String, default: "", select: false },
  oneQuestionAtATime: { type: Boolean, default: true },
  webcamRequired: { type: Boolean, default: false },
  lockQuestions: { type: Boolean, default: false },
  due: Date,
  available: Date,
  until: Date,
  questions: [question],
});

exports.QuizProgress = model("QuizProgress", "quizProgress", {
  quiz: { type: String, ref: "Quiz", required: true },
  student: { type: String, ref: "User", required: true },
  submitted: { type: Number, default: 0 },
  active: mongoose.Schema.Types.Mixed,
  latest: mongoose.Schema.Types.Mixed,
  revision: { type: Number, default: 0 },
}, { student: 1, quiz: 1 });
