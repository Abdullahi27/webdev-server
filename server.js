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

const production = process.env.SERVER_ENV !== "development";
app.use(session({
  secret: process.env.SESSION_SECRET || "kambaz",
  resave: false,
  saveUninitialized: false,
  ...(production && { proxy: true, cookie: { sameSite: "none", secure: true } }),
}));
app.use(express.json());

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

app.use((error, _req, res, _next) => {
  if (error.code === 11000) return res.status(409).json({ message: "Record already exists." });
  if (error.status === 400 || ["ValidationError", "CastError"].includes(error.name)) {
    return res.status(400).json({ message: "Invalid request fields." });
  }
  res.status(500).json({ message: "Unable to complete the request." });
});

async function start() {
  try {
    await connect();
  } catch {
    console.error("MongoDB connection failed. Check backend configuration and network access.");
    await mongoose.disconnect();
  }
  app.listen(process.env.PORT || 4000);
}

start();
