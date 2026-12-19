import mongoose from "mongoose";

const liveClassSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    courseTitle: {
      type: String,
      required: true,
    },
    educatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    educatorName: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    roomId: {
      type: String,
      required: true,
      unique: true,
    },
    isLive: {
      type: Boolean,
      default: true,
    },
    recordingUrl: {
      type: String,
      default: "",
    },
    chatLocked: {
      type: Boolean,
      default: false,
    },
    handsLocked: {
      type: Boolean,
      default: false,
    },
    mutedUsers: [{ type: String }],
    kickedUsers: [{ type: String }],
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

liveClassSchema.index({ isLive: 1, startedAt: -1 });
liveClassSchema.index({ courseId: 1, isLive: 1 });

const LiveClass = mongoose.model("LiveClass", liveClassSchema);
export default LiveClass;
