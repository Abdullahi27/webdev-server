const mongoose = require("mongoose");
const { Todo } = require("../Kambaz/Database/models");

function fields({ title, description, completed }) {
  return { title, description, completed };
}

module.exports = function Lab6(app) {
  app.get("/lab6/status", (_req, res) => {
    const mongo = mongoose.connection.readyState === 1;
    const configured = Boolean(process.env.DATABASE_CONNECTION_STRING);
    const note = configured
      ? (mongo ? "MongoDB connected" : "MongoDB unavailable")
      : "DATABASE_CONNECTION_STRING is not set";
    res.json({ mongo, configured, note, readyState: mongoose.connection.readyState });
  });

  app.get("/lab6/todos", async (req, res) => {
    const { completed } = req.query;
    if (completed === undefined) return res.json(await Todo.find());
    if (completed !== "true" && completed !== "false") return res.sendStatus(400);
    res.json(await Todo.find({ completed: completed === "true" }));
  });

  app.post("/lab6/todos", async (req, res) => {
    res.status(201).json(await Todo.create(fields(req.body)));
  });

  app.get("/lab6/todos/:id", async (req, res) => {
    const todo = await Todo.findById(req.params.id);
    if (!todo) return res.sendStatus(404);
    res.json(todo);
  });

  app.put("/lab6/todos/:id", async (req, res) => {
    const todo = await Todo.findByIdAndUpdate(req.params.id, fields(req.body),
      { returnDocument: "after", runValidators: true });
    if (!todo) return res.sendStatus(404);
    res.json(todo);
  });

  app.delete("/lab6/todos/:id", async (req, res) => {
    await Todo.findByIdAndDelete(req.params.id);
    res.sendStatus(204);
  });
};
