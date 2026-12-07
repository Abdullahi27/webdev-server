const dao = require("./dao");
const { Assignment } = require("../Database/models");
const { signedIn, courseAccess, error, pick } = require("../access");
const fields = ["title", "description", "points", "due", "available", "until"];

module.exports = function AssignmentRoutes(app) {
  app.get("/api/courses/:courseId/assignments", signedIn, async (req, res) => {
    await courseAccess(req.user, req.params.courseId);
    res.json(await dao.findForCourse(req.params.courseId));
  });
  app.post("/api/courses/:courseId/assignments", signedIn, async (req, res) => {
    const { courseId } = req.params;
    await courseAccess(req.user, courseId, true);
    res.status(201).json(await dao.create(courseId, pick(req.body, fields)));
  });

  async function canEdit(req, _res, next) {
    const item = await Assignment.findById(req.params.assignmentId);
    if (!item) throw error(404, "Assignment not found.");
    await courseAccess(req.user, item.course, true);
    next();
  }

  app.put("/api/assignments/:assignmentId", signedIn, canEdit, async (req, res) => {
    res.json(await dao.update(req.params.assignmentId, pick(req.body, fields)));
  });
  app.delete("/api/assignments/:assignmentId", signedIn, canEdit, async (req, res) => {
    await dao.remove(req.params.assignmentId);
    res.sendStatus(204);
  });
};
