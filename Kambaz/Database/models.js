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
  role: { type: String, default: "STUDENT" },
  loginId: String, section: String, lastActivity: String, totalActivity: String,
});

exports.Course = model("Course", "courses", {
  name: { type: String, required: true },
  number: String, startDate: String, endDate: String, department: String,
  credits: Number, description: String, image: { type: String, default: "/images/reactjs.jpg" },
  term: String,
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
