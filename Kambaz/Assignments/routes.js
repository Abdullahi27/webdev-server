const dao = require("./dao");
const { Course } = require("../Database/models");

module.exports = function AssignmentRoutes(app) {
  app.get("/api/courses/:courseId/assignments", async (req, res) => {
    res.json(await dao.findForCourse(req.params.courseId));
  });
  app.post("/api/courses/:courseId/assignments", async (req, res) => {
    const { courseId } = req.params;
    if (!await Course.exists({ _id: courseId })) return res.sendStatus(404);
    res.status(201).json(await dao.create(courseId, req.body));
  });
  app.put("/api/assignments/:assignmentId", async (req, res) => {
    const item = await dao.update(req.params.assignmentId, req.body);
    if (!item) return res.sendStatus(404);
    res.json(item);
  });
  app.delete("/api/assignments/:assignmentId", async (req, res) => {
    await dao.remove(req.params.assignmentId);
    res.sendStatus(204);
  });
};
