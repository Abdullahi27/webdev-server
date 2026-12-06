const dao = require("./dao");
const enrollments = require("../Enrollments/dao");

module.exports = function UserRoutes(app) {
  app.post("/api/users/signup", async (req, res) => {
    const user = await dao.createUser(req.body);
    req.session.currentUser = user;
    res.json(user);
  });

  app.post("/api/users/signin", async (req, res) => {
    const user = await dao.findUserByCredentials(req.body.username, req.body.password);
    if (!user) return res.status(401).json({ message: "Unable to sign in." });
    req.session.currentUser = user;
    res.json(user);
  });

  app.post("/api/users/signout", (req, res, next) => {
    req.session.destroy((error) => error ? next(error) : res.sendStatus(200));
  });

  app.get("/api/users/profile", async (req, res) => {
    const id = req.session.currentUser?._id;
    const user = id && await dao.findUserById(id);
    if (!user) return res.sendStatus(401);
    res.json(user);
  });

  app.get("/api/users", async (req, res) => {
    const { role, name } = req.query;
    if ([role, name].some((value) => value !== undefined && typeof value !== "string")) {
      return res.sendStatus(400);
    }
    res.json(await dao.findAllUsers({ role, name }));
  });

  app.post("/api/users", async (req, res) => res.status(201).json(await dao.createUser(req.body)));

  app.get("/api/users/:userId", async (req, res) => {
    const user = await dao.findUserById(req.params.userId);
    if (!user) return res.sendStatus(404);
    res.json(user);
  });

  app.put("/api/users/:userId", async (req, res) => {
    const user = await dao.updateUser(req.params.userId, req.body);
    if (!user) return res.sendStatus(404);
    if (req.session.currentUser?._id === req.params.userId) req.session.currentUser = user.toObject();
    res.json(user);
  });

  app.delete("/api/users/:userId", async (req, res) => {
    await dao.deleteUser(req.params.userId);
    await enrollments.deleteForUser(req.params.userId);
    res.sendStatus(204);
  });
};
