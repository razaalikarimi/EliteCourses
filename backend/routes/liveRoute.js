import express from "express";
import isAuth from "../middlewares/isAuth.js";
import {
  startLiveClass,
  endLiveClass,
  getActiveLiveClasses,
  getLiveClassByRoom,
} from "../controllers/liveController.js";

const liveRouter = express.Router();

liveRouter.get("/active", getActiveLiveClasses);
liveRouter.get("/room/:roomId", getLiveClassByRoom);
liveRouter.post("/start", isAuth, startLiveClass);
liveRouter.post("/end/:roomId", isAuth, endLiveClass);

export default liveRouter;
