require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const connect = require("./connect");
const fixtures = require("./index");
const { User, Course, Module, Assignment, Enrollment } = require("./models");
const { hashPassword } = require("../Users/dao");

async function seed() {
  if (!process.env.DATABASE_CONNECTION_STRING) {
    throw new Error("DATABASE_CONNECTION_STRING is not set");
  }
  await connect();
  const fixtureUsernames = new Set();
  for (const [model, documents] of [
    [User, fixtures.users], [Course, fixtures.courses], [Module, fixtures.modules],
    [Assignment, fixtures.assignments], [Enrollment, fixtures.enrollments],
  ]) {
    for (const { _id, ...fields } of documents) {
      if (model === Course) {
        const faculty = fixtures.users.filter(({ role }) => role === "FACULTY");
        fields.createdBy = faculty.find((user) =>
          fixtures.enrollments.some((entry) => entry.course === _id && entry.user === user._id)
        )?._id ?? faculty[0]._id;
      }
      let filter = { _id };
      if (model === User) {
        const duplicate = fixtureUsernames.has(fields.username);
        if (duplicate) {
          // Keep both fixture IDs while assigning each account a unique login.
          fields.username = `${fields.username}-${_id}`;
        } else {
          fixtureUsernames.add(fields.username);
          filter = { $or: [{ _id }, { username: fields.username }] };
        }
        fields.password = await hashPassword(fields.password);
      }
      await model.updateOne(filter, { $setOnInsert: { _id, ...fields } }, { upsert: true });
    }
    console.log(`Seed checked ${documents.length} ${model.collection.name} records.`);
  }
}

seed().catch((error) => {
  if (error.code === "PROJECT_DATABASE_REQUIRED") console.error(error.message);
  console.error("Seed failed. Check database connectivity and collection indexes.");
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
