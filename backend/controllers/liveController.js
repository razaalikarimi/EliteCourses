import LiveClass from "../models/liveClassModel.js";
import Course from "../models/courseModel.js";
import Lecture from "../models/lectureModel.js";
import User from "../models/userModel.js";
import uploadOnCloudinary from "../configs/cloudinary.js";
import { v2 as cloudinary } from "cloudinary";
import nodemailer from "nodemailer";
import jwt from "jsonwebtoken";

const emitToCourseAudience = (io, educatorId, enrolledStudents = [], event, payload) => {
  if (!io) return;
  const targets = new Set([
    educatorId?.toString(),
    ...(enrolledStudents || []).map((id) => id.toString()),
  ]);
  targets.forEach((uid) => {
    if (uid) io.to(`user:${uid}`).emit(event, payload);
  });
};

const sendLiveAlertEmails = async (students, educatorName, courseTitle, sessionTitle) => {
  if (!process.env.EMAIL || !process.env.EMAIL_PASS || !students?.length) return;
  try {
    const transporter = nodemailer.createTransport({
      service: "Gmail",
      port: 465,
      secure: true,
      auth: { user: process.env.EMAIL, pass: process.env.EMAIL_PASS },
    });
    const emails = students.map((s) => s.email).filter(Boolean);
    if (emails.length === 0) return;

    await transporter.sendMail({
      from: `"EliteCourses Live" <${process.env.EMAIL}>`,
      bcc: emails,
      subject: `🔴 LIVE NOW: ${courseTitle} — ${sessionTitle}`,
      html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
        <span style="display:inline-block;padding:4px 10px;background:#dc2626;color:#fff;border-radius:999px;font-size:11px;font-weight:bold;">LIVE NOW</span>
        <h2 style="margin:12px 0 6px;color:#111827;">${sessionTitle}</h2>
        <p style="color:#4b5563;font-size:14px;"><strong>${educatorName}</strong> just started a live class for <strong>${courseTitle}</strong>.</p>
        <p style="color:#6b7280;font-size:13px;">Open EliteCourses and click the Live Notification banner to join right now!</p>
      </div>`,
    });
  } catch (err) {
    console.error("Live email alert error:", err?.message || err);
  }
};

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
    emitToCourseAudience(io, educatorId, course.enrolledStudents, "live-class-started", liveClass);

    // Fire-and-forget email notifications to enrolled students
    if (course.enrolledStudents?.length > 0) {
      User.find({ _id: { $in: course.enrolledStudents } })
        .select("email name")
        .then((students) => sendLiveAlertEmails(students, educator.name, course.title, title.trim()))
        .catch(() => {});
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

    const course = await Course.findById(liveClass.courseId).select("enrolledStudents");
    const io = req.app.get("io");
    emitToCourseAudience(io, liveClass.educatorId, course?.enrolledStudents, "live-class-ended", {
      roomId,
      courseId: liveClass.courseId,
    });

    return res.status(200).json({ message: "Live class ended", liveClass });
  } catch (error) {
    console.error("endLiveClass error:", error);
    return res.status(500).json({ message: "Failed to end live class" });
  }
};

export const getActiveLiveClasses = async (req, res) => {
  try {
    const token = req.cookies?.token;
    if (!token) {
      return res.status(200).json({ liveClasses: [] });
    }

    let userId;
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      userId = decoded?.userId;
    } catch {
      return res.status(200).json({ liveClasses: [] });
    }

    if (!userId) {
      return res.status(200).json({ liveClasses: [] });
    }

    const userCourses = await Course.find({
      $or: [{ creator: userId }, { enrolledStudents: userId }],
    }).select("_id");
    const allowedCourseIds = userCourses.map((c) => c._id);

    const liveClasses = await LiveClass.find({
      isLive: true,
      $or: [{ educatorId: userId }, { courseId: { $in: allowedCourseIds } }],
    }).sort({ startedAt: -1 });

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

    const course = await Course.findById(liveClass.courseId).select("enrolledStudents price creator");
    const isHost = liveClass.educatorId.toString() === req.userId;
    if (!isHost && liveClass.kickedUsers?.includes(req.userId)) {
      return res.status(403).json({
        message: "You were removed from this live class by the host.",
        courseId: liveClass.courseId,
      });
    }
    const isEnrolled = course?.enrolledStudents?.some((id) => id.toString() === req.userId);
    const isFree = !course?.price || Number(course.price) === 0;

    if (!isHost && !isEnrolled && !isFree) {
      return res.status(403).json({
        message: "Please enroll in this course to attend the live class.",
        courseId: liveClass.courseId,
      });
    }

    return res.status(200).json({ liveClass });
  } catch (error) {
    console.error("getLiveClassByRoom error:", error);
    return res.status(500).json({ message: "Failed to load live session" });
  }
};

export const getLiveUploadSignature = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("role");
    if (!user || user.role !== "educator") {
      return res.status(403).json({ message: "Only educators can upload recordings" });
    }

    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });

    const timestamp = Math.round(Date.now() / 1000);
    const folder = "elitecourses_live";
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder },
      process.env.CLOUDINARY_API_SECRET
    );

    return res.status(200).json({
      timestamp,
      signature,
      folder,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
    });
  } catch (error) {
    console.error("getLiveUploadSignature error:", error);
    return res.status(500).json({ message: "Failed to generate upload signature" });
  }
};

export const publishLiveRecording = async (req, res) => {
  try {
    const { roomId } = req.params;
    const {
      lectureTitle,
      isPreviewFree,
      videoUrl: directVideoUrl,
      notesUrl: directNotesUrl,
      notesName: directNotesName,
      description,
    } = req.body;

    const liveClass = await LiveClass.findOne({ roomId });
    if (!liveClass) {
      return res.status(404).json({ message: "Live session not found" });
    }

    if (liveClass.educatorId.toString() !== req.userId) {
      return res.status(403).json({ message: "Only the host educator can publish the recording" });
    }

    const uploadedVideoFile = req.files?.video?.[0] || req.file;
    const uploadedNotesFile = req.files?.notesFile?.[0];

    let videoUrl = directVideoUrl?.trim() || "";
    if (!videoUrl) {
      if (!uploadedVideoFile) {
        return res.status(400).json({ message: "Recording video file or URL is required" });
      }
      videoUrl = await uploadOnCloudinary(uploadedVideoFile.path);
    }

    if (!videoUrl) {
      return res.status(500).json({ message: "Failed to upload recording to Cloudinary" });
    }

    let notesUrl = directNotesUrl?.trim() || "";
    let notesName = directNotesName?.trim() || "";
    if (uploadedNotesFile) {
      const cloudNotesUrl = await uploadOnCloudinary(uploadedNotesFile.path);
      if (cloudNotesUrl) {
        notesUrl = cloudNotesUrl;
        notesName = uploadedNotesFile.originalname || notesName || "Lecture Notes";
      }
    }

    const finalTitle = lectureTitle?.trim() || `[Recorded Live] ${liveClass.title}`;
    const lecture = await Lecture.create({
      lectureTitle: finalTitle,
      videoUrl,
      notesUrl,
      notesName,
      description: description?.trim() || "",
      isPreviewFree: isPreviewFree === "true" || isPreviewFree === true,
    });

    const course = await Course.findById(liveClass.courseId);
    if (course) {
      course.lectures.push(lecture._id);
      await course.save();
    }

    liveClass.recordingUrl = videoUrl;
    await liveClass.save();

    const io = req.app.get("io");
    emitToCourseAudience(
      io,
      liveClass.educatorId,
      course?.enrolledStudents,
      "live-recording-published",
      {
        courseId: liveClass.courseId,
        courseTitle: liveClass.courseTitle,
        lectureTitle: finalTitle,
      }
    );

    return res.status(201).json({
      message: "Recording uploaded and added to course curriculum!",
      lecture,
      videoUrl,
    });
  } catch (error) {
    console.error("publishLiveRecording error:", error);
    return res.status(500).json({ message: "Failed to publish recording" });
  }
};
