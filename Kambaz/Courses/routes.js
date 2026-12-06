const dao = require("./dao");
const enrollments = require("../Enrollments/dao");

module.exports = function CourseRoutes(app) {
  app.get("/api/courses", async (_req, res) => res.json(await dao.findAllCourses()));

  app.get("/api/courses/:courseId", async (req, res) => {
    const course = await dao.findCourseById(req.params.courseId);
    if (!course) return res.sendStatus(404);
    res.json(course);
  });

  app.get("/api/users/:userId/courses", async (req, res) => {
    const id = req.params.userId === "current" ? req.session.currentUser?._id : req.params.userId;
    if (!id) return res.sendStatus(401);
    res.json(await dao.findCoursesForEnrolledUser(id));
  });

  app.post("/api/courses", async (req, res) => {
    res.status(201).json(await dao.createCourse(req.body));
  });

  app.post("/api/users/current/courses", async (req, res) => {
    const userId = req.session.currentUser?._id;
    if (!userId) return res.sendStatus(401);
    const course = await dao.createCourse(req.body);
    await enrollments.enrollUserInCourse(userId, course._id);
    res.status(201).json(course);
  });

  app.put("/api/courses/:courseId", async (req, res) => {
    const course = await dao.updateCourse(req.params.courseId, req.body);
    if (!course) return res.sendStatus(404);
    res.json(course);
  });

  app.delete("/api/courses/:courseId", async (req, res) => {
    await dao.deleteCourse(req.params.courseId);
    res.sendStatus(204);
  });
};
