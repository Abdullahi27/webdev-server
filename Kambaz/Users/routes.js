const dao = require("./dao");
const enrollments = require("../Enrollments/dao");
const { signedIn, admin, error, pick } = require("../access");

const profileFields = ["username", "password", "firstName", "lastName", "email"];
const signupRoles = ["STUDENT", "FACULTY"];

function startSession(req, user) {
  return new Promise((resolve, reject) => req.session.regenerate((err) => {
    if (err) return reject(err);
    req.session.currentUser = { _id: user._id };
    req.session.save((saveError) => saveError ? reject(saveError) : resolve());
  }));
}

module.exports = function UserRoutes(app) {
  app.post("/api/users/signup", async (req, res) => {
    const role = req.body.role ?? "STUDENT";
    if (!signupRoles.includes(role)) throw error(400, "Choose Student or Faculty.");
    const user = await dao.createUser({ ...pick(req.body, profileFields), role });
    await startSession(req, user);
    res.json(user);
  });

  app.post("/api/users/signin", async (req, res) => {
    const user = await dao.findUserByCredentials(req.body.username, req.body.password);
    if (!user) throw error(401, "Unable to sign in.");
    await startSession(req, user);
    res.json(user);
  });

  app.post("/api/users/signout", (req, res, next) => {
    req.session.destroy((err) => err ? next(err) : res.clearCookie("kambaz.final.sid").sendStatus(200));
  });

  app.get("/api/users/profile", signedIn, (req, res) => res.json(req.user));

  app.get("/api/users", signedIn, admin, async (req, res) => {
    const { role, name } = req.query;
    if ([role, name].some((value) => value !== undefined && typeof value !== "string")) {
      throw error(400, "Invalid user filter.");
    }
    res.json(await dao.findAllUsers({ role, name }));
  });

  app.post("/api/users", signedIn, admin, async (req, res) => {
    res.status(201).json(await dao.createUser(pick(req.body, [...profileFields, "role", "loginId", "section"])));
  });

  app.get("/api/users/:userId", signedIn, async (req, res) => {
    if (req.user.role !== "ADMIN" && req.user._id !== req.params.userId) throw error(403, "Use your own profile.");
    const user = await dao.findUserById(req.params.userId);
    if (!user) throw error(404, "User not found.");
    res.json(user);
  });

  app.put("/api/users/:userId", signedIn, async (req, res) => {
    const isAdmin = req.user.role === "ADMIN";
    if (!isAdmin && req.user._id !== req.params.userId) throw error(403, "Use your own profile.");
    const user = await dao.updateUser(req.params.userId, pick(req.body, isAdmin ? [...profileFields, "role"] : profileFields));
    if (!user) throw error(404, "User not found.");
    res.json(user);
  });

  app.delete("/api/users/:userId", signedIn, admin, async (req, res) => {
    await dao.deleteUser(req.params.userId);
    await enrollments.deleteForUser(req.params.userId);
    res.sendStatus(204);
  });
};
