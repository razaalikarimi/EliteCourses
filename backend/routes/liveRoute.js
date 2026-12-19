import express from "express";
import isAuth from "../middlewares/isAuth.js";
import upload from "../middlewares/multer.js";
import {
  startLiveClass,
  endLiveClass,
  getActiveLiveClasses,
  getLiveClassByRoom,
  getLiveUploadSignature,
  publishLiveRecording,
} from "../controllers/liveController.js";

const liveRouter = express.Router();

liveRouter.get("/active", getActiveLiveClasses);
liveRouter.get("/upload-signature", isAuth, getLiveUploadSignature);
liveRouter.get("/room/:roomId", isAuth, getLiveClassByRoom);
liveRouter.post("/start", isAuth, startLiveClass);
liveRouter.post("/end/:roomId", isAuth, endLiveClass);
liveRouter.post(
  "/publish/:roomId",
  isAuth,
  upload.fields([
    { name: "video", maxCount: 1 },
    { name: "notesFile", maxCount: 1 },
  ]),
  publishLiveRecording
);

export default liveRouter;
