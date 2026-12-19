import LiveClass from "../models/liveClassModel.js";
import Course from "../models/courseModel.js";
import User from "../models/userModel.js";

export const startLiveClass = async (req, res) => {
  try {
    const { courseId, title } = req.body;
    const educatorId = req.userId;

    if (!courseId || !title?.trim()) {
      return res.status(400).json({ message: "Course and session title are required" });
    }

    const [educator, course] = await Promise.all([
      User.findById(educatorId).select("name role"),
      Course.findById(courseId).select("title creator enrolledStudents"),
    ]);

    if (!educator || educator.role !== "educator") {
      return res.status(403).json({ message: "Only educators can start a live class" });
    }
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    // End any previous live session for this same course so only one is active
    await LiveClass.updateMany(
      { courseId, isLive: true },
      { $set: { isLive: false, endedAt: new Date() } }
    );

    const roomId = `EliteCourses-${courseId.toString().slice(-6)}-${Date.now().toString(36)}`;
    const liveClass = await LiveClass.create({
      courseId,
      courseTitle: course.title,
      educatorId,
      educatorName: educator.name || "Educator",
      title: title.trim(),
      roomId,
      isLive: true,
    });

    const io = req.app.get("io");
    if (io) {
      io.emit("live-class-started", liveClass);
    }

    return res.status(201).json({ liveClass });
  } catch (error) {
    console.error("startLiveClass error:", error);
    return res.status(500).json({ message: "Failed to start live class" });
  }
};

export const endLiveClass = async (req, res) => {
  try {
    const { roomId } = req.params;
    const liveClass = await LiveClass.findOne({ roomId });
    if (!liveClass) {
      return res.status(404).json({ message: "Live session not found" });
    }

    if (liveClass.educatorId.toString() !== req.userId) {
      return res.status(403).json({ message: "Only the host educator can end this live class" });
    }

    liveClass.isLive = false;
    liveClass.endedAt = new Date();
    await liveClass.save();

    const io = req.app.get("io");
    if (io) {
      io.emit("live-class-ended", { roomId, courseId: liveClass.courseId });
    }

    return res.status(200).json({ message: "Live class ended", liveClass });
  } catch (error) {
    console.error("endLiveClass error:", error);
    return res.status(500).json({ message: "Failed to end live class" });
  }
};

export const getActiveLiveClasses = async (req, res) => {
  try {
    const liveClasses = await LiveClass.find({ isLive: true }).sort({ startedAt: -1 });
    return res.status(200).json({ liveClasses });
  } catch (error) {
    console.error("getActiveLiveClasses error:", error);
    return res.status(500).json({ message: "Failed to fetch live classes" });
  }
};

export const getLiveClassByRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const liveClass = await LiveClass.findOne({ roomId });
    if (!liveClass) {
      return res.status(404).json({ message: "Live session not found" });
    }
    return res.status(200).json({ liveClass });
  } catch (error) {
    console.error("getLiveClassByRoom error:", error);
    return res.status(500).json({ message: "Failed to load live session" });
  }
};
