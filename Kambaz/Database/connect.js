const mongoose = require("mongoose");
const models = require("./models");

const database = "kambaz_final";

async function connect() {
  const uri = process.env.DATABASE_CONNECTION_STRING;
  if (!/^mongodb(?:\+srv)?:\/\/[^/?#]+\/kambaz_final(?:\?[^#]*)?$/.test(uri || "")) {
    const error = new Error("DATABASE_CONNECTION_STRING must explicitly target kambaz_final.");
    error.code = "PROJECT_DATABASE_REQUIRED";
    throw error;
  }
  await mongoose.connect(uri, { dbName: database, serverSelectionTimeoutMS: 5000 });
  await Promise.all(Object.values(models).map((model) => model.init()));
}

module.exports = connect;
