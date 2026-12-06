const { Enrollment, User } = require("../Database/models");

module.exports = {
  enrollUserInCourse: (user, course) =>
    Enrollment.findOneAndUpdate({ user, course }, { $setOnInsert: { user, course } },
      { upsert: true, returnDocument: "after", runValidators: true }),
  unenrollUserFromCourse: (user, course) => Enrollment.deleteOne({ user, course }),
  deleteForUser: (user) => Enrollment.deleteMany({ user }),
  deleteForCourse: (course) => Enrollment.deleteMany({ course }),
  findForUser: (user) => Enrollment.find({ user }),
  async findUsersForCourse(course) {
    const enrollments = await Enrollment.find({ course }).select("user");
    return User.find({ _id: { $in: enrollments.map(({ user }) => user) } });
  },
};
