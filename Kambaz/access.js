const { User, Course, Enrollment } = require("./Database/models");

function error(status, message) {
  return Object.assign(new Error(message), { status });
}

async function signedIn(req, _res, next) {
  const id = req.session.currentUser?._id;
  req.user = id && await User.findById(id);
  if (!req.user) throw error(401, "Sign in to continue.");
  next();
}

function admin(req, _res, next) {
  if (req.user.role !== "ADMIN") throw error(403, "Administrator access required.");
  next();
}

async function courseAccess(user, courseId, write = false) {
  const course = await Course.findById(courseId);
  if (!course) throw error(404, "Course not found.");
  const owns = user.role === "FACULTY" && course.createdBy === user._id;
  if (owns) return course;
  if (!write && await Enrollment.exists({ user: user._id, course: courseId })) return course;
  throw error(403, "You do not have access to this course action.");
}

function pick(fields, keys) {
  return Object.fromEntries(keys.filter((key) => Object.hasOwn(fields, key)).map((key) => [key, fields[key]]));
}

module.exports = { error, signedIn, admin, courseAccess, pick };
