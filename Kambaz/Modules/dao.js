const { Module } = require("../Database/models");

module.exports = {
  findForCourse: (course) => Module.find({ course }),
  create: (course, { _id, ...fields }) => Module.create({ ...fields, course }),
  update: (id, { _id, course, ...fields }) =>
    Module.findByIdAndUpdate(id, fields, { returnDocument: "after", runValidators: true }),
  remove: (id) => Module.findByIdAndDelete(id),
};
