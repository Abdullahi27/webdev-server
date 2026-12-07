const { Course } = require("../Database/models");
const enrollments = require("../Enrollments/dao");

module.exports = {
  findCourseById: (id) => Course.findById(id),
  findOwnedCourses: (createdBy) => Course.find({ createdBy }),
  findAllCourses: () => Course.find(),
  async findCoursesForEnrolledUser(userId) {
    const entries = await enrollments.findForUser(userId);
    return Course.find({ _id: { $in: entries.map(({ course }) => course) } });
  },
  createCourse: ({ _id, ...course }) => Course.create(course),
  async deleteCourse(id) {
    await Course.findByIdAndDelete(id);
    await enrollments.deleteForCourse(id);
  },
  updateCourse: (id, { _id, ...course }) =>
    Course.findByIdAndUpdate(id, course, { returnDocument: "after", runValidators: true }),
};
