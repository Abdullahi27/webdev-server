const dao = require("./dao");
const { Course } = require("../Database/models");
const { signedIn, courseAccess, error } = require("../access");

module.exports = function EnrollmentRoutes(app) {
  app.get("/api/users/current/enrollments", signedIn, async (req, res) => {
    res.json(await dao.findForUser(req.user._id));
  });

  app.get("/api/courses/:courseId/users", signedIn, async (req, res) => {
    await courseAccess(req.user, req.params.courseId);
    const users = await dao.findUsersForCourse(req.params.courseId);
    res.json(users.map(({ _id, username, firstName, lastName, role, loginId, section, lastActivity, totalActivity }) =>
      ({ _id, username, firstName, lastName, role, loginId, section, lastActivity, totalActivity })));
  });

  async function studentEnrollment(req, _res, next) {
    if (req.user.role !== "STUDENT" || !["current", req.user._id].includes(req.params.userId)) {
      throw error(403, "Students may manage their own enrollment.");
    }
    if (!await Course.exists({ _id: req.params.courseId })) throw error(404, "Course not found.");
    next();
  }

  app.post("/api/users/:userId/courses/:courseId", signedIn, studentEnrollment, async (req, res) => {
    res.json(await dao.enrollUserInCourse(req.user._id, req.params.courseId));
  });

  app.delete("/api/users/:userId/courses/:courseId", signedIn, studentEnrollment, async (req, res) => {
    await dao.unenrollUserFromCourse(req.user._id, req.params.courseId);
    res.sendStatus(204);
  });
};
