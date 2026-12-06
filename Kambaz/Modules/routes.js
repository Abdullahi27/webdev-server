const dao = require("./dao");
const { Course } = require("../Database/models");

module.exports = function ModuleRoutes(app) {
  app.get("/api/courses/:courseId/modules", async (req, res) => {
    res.json(await dao.findForCourse(req.params.courseId));
  });
  app.post("/api/courses/:courseId/modules", async (req, res) => {
    const { courseId } = req.params;
    if (!await Course.exists({ _id: courseId })) return res.sendStatus(404);
    res.status(201).json(await dao.create(courseId, req.body));
  });
  app.put("/api/modules/:moduleId", async (req, res) => {
    const item = await dao.update(req.params.moduleId, req.body);
    if (!item) return res.sendStatus(404);
    res.json(item);
  });
  app.delete("/api/modules/:moduleId", async (req, res) => {
    await dao.remove(req.params.moduleId);
    res.sendStatus(204);
  });
};
