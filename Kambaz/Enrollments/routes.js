const dao = require("./dao");
const { User, Course } = require("../Database/models");

module.exports = function EnrollmentRoutes(app) {
  app.get("/api/users/current/enrollments", async (req, res) => {
    const id = req.session.currentUser?._id;
    if (!id) return res.sendStatus(401);
    res.json(await dao.findForUser(id));
  });

  app.get("/api/courses/:courseId/users", async (req, res) => {
    res.json(await dao.findUsersForCourse(req.params.courseId));
  });

  app.post("/api/users/:userId/courses/:courseId", async (req, res) => {
    const { userId, courseId } = req.params;
    const [user, course] = await Promise.all([User.exists({ _id: userId }), Course.exists({ _id: courseId })]);
    if (!user || !course) return res.sendStatus(404);
    res.json(await dao.enrollUserInCourse(userId, courseId));
  });

  app.delete("/api/users/:userId/courses/:courseId", async (req, res) => {
    await dao.unenrollUserFromCourse(req.params.userId, req.params.courseId);
    res.sendStatus(204);
  });
};
