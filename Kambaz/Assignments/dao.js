const { Assignment } = require("../Database/models");

module.exports = {
  findForCourse: (course) => Assignment.find({ course }),
  create: (course, { _id, ...fields }) => Assignment.create({ ...fields, course }),
  update: (id, { _id, course, ...fields }) =>
    Assignment.findByIdAndUpdate(id, fields, { returnDocument: "after", runValidators: true }),
  remove: (id) => Assignment.findByIdAndDelete(id),
};
