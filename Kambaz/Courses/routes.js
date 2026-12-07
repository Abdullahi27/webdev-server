const dao = require("./dao");
const enrollments = require("../Enrollments/dao");
const { signedIn, courseAccess, error, pick } = require("../access");
const fields = ["name", "number", "startDate", "endDate", "department", "credits", "description", "image", "term"];

module.exports = function CourseRoutes(app) {
  app.get("/api/courses", signedIn, async (_req, res) => res.json(await dao.findAllCourses()));

  app.get("/api/courses/:courseId", signedIn, async (req, res) => {
    res.json(await courseAccess(req.user, req.params.courseId));
  });

  app.get("/api/users/:userId/courses", signedIn, async (req, res) => {
    if (!["current", req.user._id].includes(req.params.userId)) throw error(403, "Use your own account.");
    const courses = req.user.role === "FACULTY"
      ? await dao.findOwnedCourses(req.user._id)
      : await dao.findCoursesForEnrolledUser(req.user._id);
    res.json(courses);
  });

  async function create(req, res) {
    if (req.user.role !== "FACULTY") throw error(403, "Faculty access required.");
    const course = await dao.createCourse({ ...pick(req.body, fields), createdBy: req.user._id });
    await enrollments.enrollUserInCourse(req.user._id, course._id);
    res.status(201).json(course);
  }

  app.post(["/api/courses", "/api/users/current/courses"], signedIn, create);

  app.put("/api/courses/:courseId", signedIn, async (req, res) => {
    await courseAccess(req.user, req.params.courseId, true);
    res.json(await dao.updateCourse(req.params.courseId, pick(req.body, fields)));
  });

  app.delete("/api/courses/:courseId", signedIn, async (req, res) => {
    await courseAccess(req.user, req.params.courseId, true);
    await dao.deleteCourse(req.params.courseId);
    res.sendStatus(204);
  });
};
