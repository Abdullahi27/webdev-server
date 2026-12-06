const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const { User } = require("../Database/models");
const derive = promisify(scrypt);

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64);
  return `scrypt:${salt}:${key.toString("hex")}`;
}

function publicUser(user) {
  const { password, ...profile } = user.toObject();
  return profile;
}

function findAllUsers({ role, name } = {}) {
  const filter = {};
  if (role) filter.role = role;
  if (name) {
    const literal = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(literal, "i");
    filter.$or = [{ firstName: match }, { lastName: match }];
  }
  return User.find(filter);
}

async function findUserByCredentials(username, password) {
  if (typeof username !== "string" || typeof password !== "string") return null;
  const user = await User.findOne({ username }).select("+password");
  if (!user) return null;
  const stored = user.password;
  if (!stored.startsWith("scrypt:")) {
    return stored === password ? publicUser(user) : null;
  }
  const [, salt, digest] = stored.split(":");
  const expected = Buffer.from(digest, "hex");
  const key = await derive(password, salt, expected.length);
  return timingSafeEqual(key, expected) ? publicUser(user) : null;
}

async function createUser(fields) {
  if (typeof fields.username !== "string" || typeof fields.password !== "string" || !fields.password) {
    const error = new Error("Username and password are required.");
    error.status = 400;
    throw error;
  }
  const { _id, ...profile } = fields;
  return publicUser(await User.create({ ...profile, password: await hashPassword(profile.password) }));
}

async function updateUser(id, fields) {
  const { _id, password, ...profile } = fields;
  if (typeof password === "string" && password) profile.password = await hashPassword(password);
  return User.findByIdAndUpdate(id, profile, { returnDocument: "after", runValidators: true });
}

module.exports = {
  createUser, findAllUsers, findUserByCredentials, hashPassword, updateUser,
  findUserById: (id) => User.findById(id),
  deleteUser: (id) => User.findByIdAndDelete(id),
};
