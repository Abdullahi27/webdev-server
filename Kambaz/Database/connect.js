const mongoose = require("mongoose");
const models = require("./models");

async function connect() {
  if (!process.env.DATABASE_CONNECTION_STRING) return;
  await mongoose.connect(process.env.DATABASE_CONNECTION_STRING, {
    serverSelectionTimeoutMS: 5000,
  });
  await Promise.all(Object.values(models).map((model) => model.init()));
}

module.exports = connect;
