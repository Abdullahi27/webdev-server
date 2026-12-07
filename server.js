require("dotenv").config({ quiet: true });

const express = require("express");
const cors = require("cors");
const session = require("express-session");
const mongoose = require("mongoose");
const connect = require("./Kambaz/Database/connect");

const app = express();
app.use(cors({
  credentials: true,
  origin: process.env.CLIENT_URL || "http://localhost:3000",
}));

const production = process.env.NODE_ENV === "production" || process.env.SERVER_ENV === "production";
const sessionSecret = process.env.SESSION_SECRET;
if (production && (!sessionSecret || sessionSecret.length < 24)) {
  console.error("Configure a project SESSION_SECRET of at least 24 characters.");
  process.exit(1);
}
app.use(session({
  name: "kambaz.final.sid",
  secret: sessionSecret || require("node:crypto").randomBytes(32).toString("hex"),
  resave: false,
  saveUninitialized: false,
  ...(production && { proxy: true, cookie: { sameSite: "none", secure: true } }),
}));
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

require("./Lab5")(app);
app.get(["/", "/hello"], (_req, res) => res.send("Hello World!"));

app.use(["/api", "/lab6/todos"], (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ message: "MongoDB is unavailable." });
  }
  next();
});
require("./Lab6")(app);
require("./Kambaz/Users/routes")(app);
require("./Kambaz/Courses/routes")(app);
require("./Kambaz/Modules/routes")(app);
require("./Kambaz/Assignments/routes")(app);
require("./Kambaz/Enrollments/routes")(app);
require("./Kambaz/Quizzes/routes")(app);

app.use((error, _req, res, _next) => {
  if ([400, 401, 403, 404, 409, 410].includes(error.status) && error.type !== "entity.parse.failed") {
    return res.status(error.status).json({ message: error.message });
  }
  if (error.code === 11000) return res.status(409).json({ message: "Record already exists." });
  if (error.status === 400 || ["ValidationError", "CastError"].includes(error.name)) {
    return res.status(400).json({ message: "Invalid request fields." });
  }
  res.status(500).json({ message: "Unable to complete the request." });
});

async function start() {
  try {
    await connect();
  } catch (error) {
    console.error(error.code === "PROJECT_DATABASE_REQUIRED"
      ? error.message
      : "MongoDB connection failed. Check backend configuration and network access.");
    await mongoose.disconnect();
    process.exitCode = 1;
    return;
  }
  app.listen(process.env.PORT || 4000);
}

start();
