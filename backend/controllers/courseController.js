import uploadOnCloudinary from "../configs/cloudinary.js";
import { v2 as cloudinary } from "cloudinary";
import { Readable } from "stream";
import Course from "../models/courseModel.js";
import Lecture from "../models/lectureModel.js";
import User from "../models/userModel.js";

// BUG 10 FIX: Added educator role check helper
const requireEducator = async (userId, res) => {
  const user = await User.findById(userId).select("role");
  if (!user || user.role !== "educator") {
    res.status(403).json({ message: "Only educators can perform this action." });
    return false;
  }
  return true;
};

export const createCourse = async (req, res) => {
  try {
    // BUG 10 FIX: Only educators can create courses
    if (!(await requireEducator(req.userId, res))) return;

    const { title, category } = req.body;
    if (!title || !category) {
      return res
        .status(400)
        .json({ message: "title and category is required" });
    }
    const course = await Course.create({
      title,
      category,
      creator: req.userId,
    });

    return res.status(201).json(course);
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to create course ${error}` });
  }
};

export const getPublishedCourses = async (req, res) => {
  try {
    const courses = await Course.find({ isPublished: true }).populate(
      "lectures reviews"
    );
    if (!courses) {
      return res.status(404).json({ message: "Course not found" });
    }

    return res.status(200).json(courses);
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to get All  courses ${error}` });
  }
};

export const getCreatorCourses = async (req, res) => {
  try {
    const userId = req.userId;
    const courses = await Course.find({ creator: userId });
    if (!courses) {
      return res.status(404).json({ message: "Course not found" });
    }
    return res.status(200).json(courses);
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to get creator courses ${error}` });
  }
};

export const editCourse = async (req, res) => {
  try {
    // BUG 10 FIX: Only educators can edit courses
    if (!(await requireEducator(req.userId, res))) return;

    const { courseId } = req.params;
    const {
      title,
      subTitle,
      description,
      category,
      level,
      price,
      isPublished,
    } = req.body;

    let course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    // BUG 4 FIX: Only add thumbnail to updateData if a new file was uploaded
    // Prevents overwriting existing thumbnail with undefined
    const updateData = {
      title,
      subTitle,
      description,
      category,
      level,
      price,
      isPublished,
    };
    if (req.file) {
      updateData.thumbnail = await uploadOnCloudinary(req.file.path);
    }

    course = await Course.findByIdAndUpdate(courseId, updateData, {
      new: true,
    });
    return res.status(201).json(course);
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to update course ${error}` });
  }
};

export const getCourseById = async (req, res) => {
  try {
    const { courseId } = req.params;
    let course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }
    return res.status(200).json(course);
  } catch (error) {
    return res.status(500).json({ message: `Failed to get course ${error}` });
  }
};
export const removeCourse = async (req, res) => {
  try {
    // BUG 10 FIX: Only educators can remove courses
    if (!(await requireEducator(req.userId, res))) return;

    const courseId = req.params.courseId;
    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    await course.deleteOne();
    return res.status(200).json({ message: "Course Removed Successfully" });
  } catch (error) {
    console.error(error);
    return res
      .status(500)
      .json({ message: `Failed to remove course ${error}` });
  }
};

export const createLecture = async (req, res) => {
  try {
    // BUG 10 FIX: Only educators can create lectures
    if (!(await requireEducator(req.userId, res))) return;

    const { lectureTitle } = req.body;
    const { courseId } = req.params;

    if (!lectureTitle || !courseId) {
      return res.status(400).json({ message: "Lecture Title required" });
    }
    const lecture = await Lecture.create({ lectureTitle });
    const course = await Course.findById(courseId);
    if (course) {
      course.lectures.push(lecture._id);
    }
    await course.populate("lectures");
    await course.save();
    return res.status(201).json({ lecture, course });
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to Create Lecture ${error}` });
  }
};

export const getCourseLecture = async (req, res) => {
  try {
    const { courseId } = req.params;
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }
    await course.populate("lectures");
    // BUG 11 FIX: Removed unnecessary course.save() from a GET endpoint
    // Calling save() on a read operation was updating updatedAt on every view
    return res.status(200).json(course);
  } catch (error) {
    return res.status(500).json({ message: `Failed to get Lectures ${error}` });
  }
};

export const editLecture = async (req, res) => {
  try {
    // BUG 10 FIX: Only educators can edit lectures
    if (!(await requireEducator(req.userId, res))) return;

    const { lectureId } = req.params;
    const { isPreviewFree, lectureTitle, description } = req.body;
    const lecture = await Lecture.findById(lectureId);
    if (!lecture) {
      return res.status(404).json({ message: "Lecture not found" });
    }

    const uploadedVideo = req.files?.videoUrl?.[0] || (req.file?.fieldname === "videoUrl" ? req.file : null);
    if (uploadedVideo) {
      const videoUrl = await uploadOnCloudinary(uploadedVideo.path);
      if (videoUrl) lecture.videoUrl = videoUrl;
    }

    const uploadedNotes = req.files?.notesFile?.[0];
    if (uploadedNotes) {
      const notesUrl = await uploadOnCloudinary(uploadedNotes.path);
      if (notesUrl) {
        lecture.notesUrl = notesUrl;
        lecture.notesName = uploadedNotes.originalname;
      }
    }

    if (lectureTitle) {
      lecture.lectureTitle = lectureTitle;
    }
    if (description !== undefined) {
      lecture.description = description;
    }
    if (isPreviewFree !== undefined) {
      lecture.isPreviewFree = isPreviewFree === "true" || isPreviewFree === true;
    }

    await lecture.save();
    return res.status(200).json(lecture);
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to edit Lectures ${error}` });
  }
};

export const removeLecture = async (req, res) => {
  try {
    // BUG 10 FIX: Only educators can remove lectures
    if (!(await requireEducator(req.userId, res))) return;

    const { lectureId } = req.params;
    const lecture = await Lecture.findByIdAndDelete(lectureId);
    if (!lecture) {
      return res.status(404).json({ message: "Lecture not found" });
    }
    //remove the lecture from associated course

    await Course.updateOne(
      { lectures: lectureId },
      { $pull: { lectures: lectureId } }
    );
    return res.status(200).json({ message: "Lecture Remove Successfully" });
  } catch (error) {
    return res
      .status(500)
      .json({ message: `Failed to remove Lectures ${error}` });
  }
};

//get Creator data

// controllers/userController.js

export const getCreatorById = async (req, res) => {
  try {
    const { userId } = req.body;

    const user = await User.findById(userId).select("-password"); // Exclude password

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json(user);
  } catch (error) {
    console.error("Error fetching user by ID:", error);
    res.status(500).json({ message: "get Creator error" });
  }
};

export const getLectureNotes = async (req, res) => {
  try {
    const { lectureId } = req.params;
    const lecture = await Lecture.findById(lectureId).select("notesUrl notesName lectureTitle");
    if (!lecture || !lecture.notesUrl) {
      return res.status(404).json({ message: "Lecture notes not found" });
    }

    let fetchUrl = lecture.notesUrl;
    const cloudMatch = lecture.notesUrl.match(
      /res\.cloudinary\.com\/[^/]+\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+)$/i
    );

    if (cloudMatch) {
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
      });

      const resourceType = cloudMatch[1].toLowerCase();
      const assetPath = decodeURIComponent(cloudMatch[2].split("?")[0]);
      let publicId = assetPath;
      let format = "";

      if (resourceType !== "raw") {
        const lastDot = assetPath.lastIndexOf(".");
        if (lastDot > 0) {
          publicId = assetPath.slice(0, lastDot);
          format = assetPath.slice(lastDot + 1);
        }
      }

      fetchUrl = cloudinary.utils.private_download_url(publicId, format, {
        resource_type: resourceType,
        type: "upload",
      });
    }

    const upstream = await fetch(fetchUrl);
    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).json({ message: "Unable to load lecture notes" });
    }

    const rawFileName = (lecture.notesName || `${lecture.lectureTitle || "lecture-notes"}.pdf`).replace(/["\r\n]/g, "");
    const isDownload = req.query.download === "1";
    const isPdf = rawFileName.toLowerCase().endsWith(".pdf") || lecture.notesUrl.toLowerCase().includes(".pdf");
    const contentType = upstream.headers.get("content-type") || (isPdf ? "application/pdf" : "application/octet-stream");

    res.setHeader("Content-Type", isPdf ? "application/pdf" : contentType);
    res.setHeader("Content-Disposition", `${isDownload ? "attachment" : "inline"}; filename="${rawFileName}"`);
    res.setHeader("Cache-Control", "private, max-age=300");
    // Allow frontend origin to embed PDF notes in an iframe
    res.removeHeader("X-Frame-Options");
    const allowedFrameAncestors = [
      "'self'",
      "https://elitecourses.alirazakarimi.in",
      "http://localhost:5173",
      process.env.FRONTEND_URL,
    ]
      .filter(Boolean)
      .join(" ");
    res.setHeader("Content-Security-Policy", `default-src 'self'; frame-ancestors ${allowedFrameAncestors}`);

    Readable.fromWeb(upstream.body).pipe(res);
  } catch (error) {
    console.error("getLectureNotes error:", error);
    return res.status(500).json({ message: "Failed to fetch lecture notes" });
  }
};
