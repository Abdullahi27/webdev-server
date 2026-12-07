const dao = require("./dao");
const { Module } = require("../Database/models");
const { signedIn, courseAccess, error, pick } = require("../access");
const fields = ["name", "description", "lessons"];

module.exports = function ModuleRoutes(app) {
  app.get("/api/courses/:courseId/modules", signedIn, async (req, res) => {
    await courseAccess(req.user, req.params.courseId);
    res.json(await dao.findForCourse(req.params.courseId));
  });
  app.post("/api/courses/:courseId/modules", signedIn, async (req, res) => {
    const { courseId } = req.params;
    await courseAccess(req.user, courseId, true);
    res.status(201).json(await dao.create(courseId, pick(req.body, fields)));
  });

  async function canEdit(req, _res, next) {
    const item = await Module.findById(req.params.moduleId);
    if (!item) throw error(404, "Module not found.");
    await courseAccess(req.user, item.course, true);
    next();
  }

  app.put("/api/modules/:moduleId", signedIn, canEdit, async (req, res) => {
    res.json(await dao.update(req.params.moduleId, pick(req.body, fields)));
  });
  app.delete("/api/modules/:moduleId", signedIn, canEdit, async (req, res) => {
    await dao.remove(req.params.moduleId);
    res.sendStatus(204);
  });
};
