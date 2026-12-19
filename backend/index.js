
// import express from "express";
// import dotenv from "dotenv";
// import connectDb from "./configs/db.js";
// import authRouter from "./routes/authRoute.js";
// import cookieParser from "cookie-parser";
// import cors from "cors";
// import userRouter from "./routes/userRoute.js";
// import courseRouter from "./routes/courseRoute.js";
// import paymentRouter from "./routes/paymentRoute.js";
// import aiRouter from "./routes/aiRoute.js";
// import reviewRouter from "./routes/reviewRoute.js";
// import doubtRouter from "./routes/doubtRoute.js";
// import ingestRouter from "./routes/ingestRoute.js";

// dotenv.config();

// let port = process.env.PORT || 8000;
// let app = express();

// const allowedOrigins = [
//   "http://localhost:5173",               
//   "http://127.0.0.1:5173",               
//   "https://elitecoursesf.onrender.com",  
// ];

// app.use(
//   cors({
//     origin: function (origin, callback) {
    
//       if (!origin || allowedOrigins.includes(origin)) {
//         callback(null, true);
//       } else {
//         console.log("Blocked by CORS:", origin);
//         callback(new Error("Not allowed by CORS"));
//       }
//     },
//     credentials: true,
//   })
// );

// app.use(express.json({ limit: "50mb" }));
// app.use(express.urlencoded({ limit: "50mb", extended: true }));
// app.use(cookieParser());


// app.use("/api/auth", authRouter);
// app.use("/api/user", userRouter);
// app.use("/api/course", courseRouter);
// app.use("/api/payment", paymentRouter);
// app.use("/api/ai", aiRouter);
// app.use("/api/review", reviewRouter);
// app.use("/api/doubt", doubtRouter);
// app.use("/api/ingest", ingestRouter);

// app.get("/", (req, res) => {
//   res.send("Hello From Server");
// });

// app.listen(port, () => {
//   console.log("Server Started on port", port);
//   connectDb();
// });













import express from "express";
import http from "http";
import { Server } from "socket.io";
import compression from "compression";
import dotenv from "dotenv";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import LiveClass from "./models/liveClassModel.js";
import connectDb from "./configs/db.js";
import authRouter from "./routes/authRoute.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import userRouter from "./routes/userRoute.js";
import courseRouter from "./routes/courseRoute.js";
import paymentRouter from "./routes/paymentRoute.js";
import aiRouter from "./routes/aiRoute.js";
import reviewRouter from "./routes/reviewRoute.js";
import doubtRouter from "./routes/doubtRoute.js";
import ingestRouter from "./routes/ingestRoute.js";
import liveRouter from "./routes/liveRoute.js";

dotenv.config();

const port = process.env.PORT || 8000;
const app = express();

const envOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// Allowed frontend origins
const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",

  // Old Render frontend
  "https://elitecoursesf.onrender.com",

  // New Vercel frontend
  "https://elitecourses.alirazakarimi.in",
  "https://elite-courses-ten.vercel.app",
  ...envOrigins,
];

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// Rate limiting for auth & AI endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many auth requests, please try again later." },
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many AI requests, please slow down and try again." },
});

// CORS Configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.error("Blocked by CORS:", origin);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Middleware
app.use(compression());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cookieParser());

// Strip MongoDB operators ($ / .) to prevent NoSQL injection
const sanitizeInPlace = (obj) => {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach(sanitizeInPlace);
    return;
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith("$") || key.includes(".")) {
      delete obj[key];
    } else {
      sanitizeInPlace(obj[key]);
    }
  }
};
app.use((req, res, next) => {
  sanitizeInPlace(req.body);
  sanitizeInPlace(req.params);
  sanitizeInPlace(req.query);
  next();
});

// API Routes
app.use("/api/auth", authLimiter, authRouter);
app.use("/api/user", userRouter);
app.use("/api/course", courseRouter);
app.use("/api/payment", paymentRouter);
app.use("/api/ai", aiLimiter, aiRouter);
app.use("/api/review", reviewRouter);
app.use("/api/doubt", aiLimiter, doubtRouter);
app.use("/api/ingest", ingestRouter);
app.use("/api/live", liveRouter);

// Health Check
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "EliteCourses Backend is running!",
  });
});

// HTTP + Socket.IO Server
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  },
});

app.set("io", io);

const roomRosters = new Map(); // roomId -> Map(socketId -> { socketId, userId, name, role })
const roomModeration = new Map(); // roomId -> { chatLocked, handsLocked, mutedUsers: Set, kickedUsers: Set, educatorId }

const getOrLoadModeration = async (roomId) => {
  if (roomModeration.has(roomId)) return roomModeration.get(roomId);
  const lc = await LiveClass.findOne({ roomId }).select("educatorId chatLocked handsLocked mutedUsers kickedUsers").lean();
  if (!lc) return null;
  const state = {
    educatorId: lc.educatorId?.toString(),
    chatLocked: Boolean(lc.chatLocked),
    handsLocked: Boolean(lc.handsLocked),
    mutedUsers: new Set(lc.mutedUsers || []),
    kickedUsers: new Set(lc.kickedUsers || []),
  };
  roomModeration.set(roomId, state);
  return state;
};

const parseCookieToken = (cookieHeader = "") => {
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("token="));
  return match ? decodeURIComponent(match.slice(6)) : null;
};

io.use((socket, next) => {
  try {
    const token = parseCookieToken(socket.handshake.headers?.cookie || "");
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded?.userId) {
        socket.data.verifiedUserId = decoded.userId.toString();
      }
    }
  } catch {
    // Unauthenticated socket remains guest (verifiedUserId = undefined)
  }
  next();
});

io.on("connection", (socket) => {
  if (socket.data.verifiedUserId) {
    socket.join(`user:${socket.data.verifiedUserId}`);
    socket.data.userId = socket.data.verifiedUserId;
  }

  socket.on("register-user", () => {
    if (socket.data.verifiedUserId) {
      socket.join(`user:${socket.data.verifiedUserId}`);
    }
  });

  const emitRoomState = (roomId) => {
    const rosterMap = roomRosters.get(roomId);
    const participants = rosterMap ? Array.from(rosterMap.values()) : [];
    const count = io.sockets.adapter.rooms.get(roomId)?.size || participants.length;
    io.to(roomId).emit("room-participants", { roomId, count });
    io.to(roomId).emit("room-roster", { roomId, participants });
  };

  const emitModerationState = (roomId) => {
    const mod = roomModeration.get(roomId);
    if (!mod) return;
    io.to(roomId).emit("room-moderation-state", {
      roomId,
      chatLocked: mod.chatLocked,
      handsLocked: mod.handsLocked,
      mutedUserIds: Array.from(mod.mutedUsers),
    });
  };

  socket.on("join-live-room", async (payload) => {
    const roomId = typeof payload === "string" ? payload : payload?.roomId;
    if (!roomId) return;

    const mod = await getOrLoadModeration(roomId);
    let userId = socket.data.verifiedUserId;

    // Cross-origin fallback (e.g. Brave Shields blocking third-party cookies on WS):
    // Only accept payload.userId if verified in DB as host or enrolled student of this live class
    if (!userId && typeof payload === "object" && payload?.userId && mod) {
      const candidateId = payload.userId.toString();
      if (mod.educatorId === candidateId) {
        userId = candidateId;
      } else {
        const lc = await LiveClass.findOne({ roomId }).populate("courseId", "enrolledStudents price").lean();
        const isEnrolled = lc?.courseId?.enrolledStudents?.some((id) => id.toString() === candidateId);
        const isFree = !lc?.courseId?.price || Number(lc.courseId.price) === 0;
        if (isEnrolled || isFree) {
          userId = candidateId;
        }
      }
    }

    if (!userId) return;

    const name = (typeof payload === "object" ? payload?.name : "Participant") || "Participant";
    const role = (typeof payload === "object" ? payload?.role : "student") || "student";

    if (mod && mod.kickedUsers.has(userId)) {
      socket.emit("kicked-from-live", {
        roomId,
        reason: "You were removed from this live class by the host.",
      });
      return;
    }

    socket.join(roomId);
    socket.data.liveRoomId = roomId;
    socket.data.userId = userId;
    socket.data.isHost = Boolean(mod && mod.educatorId === userId);

    if (!roomRosters.has(roomId)) roomRosters.set(roomId, new Map());
    roomRosters.get(roomId).set(socket.id, { socketId: socket.id, userId, name, role });

    emitRoomState(roomId);
    if (mod) {
      socket.emit("room-moderation-state", {
        roomId,
        chatLocked: mod.chatLocked,
        handsLocked: mod.handsLocked,
        mutedUserIds: Array.from(mod.mutedUsers),
      });
    }
  });

  socket.on("leave-live-room", (roomId) => {
    if (!roomId) return;
    socket.leave(roomId);
    roomRosters.get(roomId)?.delete(socket.id);
    emitRoomState(roomId);
  });

  // Host Moderation Controls (server-verified)
  socket.on("host-toggle-chat", async ({ roomId, locked }) => {
    if (!roomId || !socket.data.isHost) return;
    const mod = await getOrLoadModeration(roomId);
    if (!mod) return;
    mod.chatLocked = Boolean(locked);
    emitModerationState(roomId);
    LiveClass.updateOne({ roomId }, { $set: { chatLocked: mod.chatLocked } }).catch(() => {});
  });

  socket.on("host-toggle-hands", async ({ roomId, locked }) => {
    if (!roomId || !socket.data.isHost) return;
    const mod = await getOrLoadModeration(roomId);
    if (!mod) return;
    mod.handsLocked = Boolean(locked);
    emitModerationState(roomId);
    LiveClass.updateOne({ roomId }, { $set: { handsLocked: mod.handsLocked } }).catch(() => {});
  });

  socket.on("host-clear-all-hands", ({ roomId }) => {
    if (!roomId || !socket.data.isHost) return;
    io.to(roomId).emit("all-hands-cleared");
  });

  socket.on("host-mute-student", async ({ roomId, targetUserId, muted }) => {
    if (!roomId || !targetUserId || !socket.data.isHost) return;
    const mod = await getOrLoadModeration(roomId);
    if (!mod) return;
    if (muted) mod.mutedUsers.add(targetUserId.toString());
    else mod.mutedUsers.delete(targetUserId.toString());
    emitModerationState(roomId);
    LiveClass.updateOne({ roomId }, { $set: { mutedUsers: Array.from(mod.mutedUsers) } }).catch(() => {});
  });

  socket.on("host-kick-student", async ({ roomId, targetSocketId, targetUserId }) => {
    if (!roomId || !socket.data.isHost) return;
    const mod = await getOrLoadModeration(roomId);
    if (mod && targetUserId) {
      mod.kickedUsers.add(targetUserId.toString());
      LiveClass.updateOne({ roomId }, { $addToSet: { kickedUsers: targetUserId.toString() } }).catch(() => {});
    }
    if (targetSocketId) {
      io.to(targetSocketId).emit("kicked-from-live", {
        roomId,
        reason: "You were removed from this live class by the host.",
      });
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) targetSocket.leave(roomId);
      roomRosters.get(roomId)?.delete(targetSocketId);
      emitRoomState(roomId);
    }
  });

  socket.on("raise-hand", async ({ roomId, userId, studentName }) => {
    if (!roomId || !studentName) return;
    const mod = await getOrLoadModeration(roomId);
    if (mod?.handsLocked && !socket.data.isHost) return;
    io.to(roomId).emit("hand-raised", { userId, studentName, raisedAt: new Date().toISOString() });
  });

  socket.on("clear-hand", ({ roomId, userId }) => {
    if (!roomId) return;
    if (!socket.data.isHost && socket.data.userId !== userId?.toString()) return;
    io.to(roomId).emit("hand-cleared", { userId });
  });

  // Native WebRTC Signaling for Live Classroom
  socket.on("webrtc-student-ready", ({ roomId }) => {
    if (!roomId) return;
    socket.to(roomId).emit("webrtc-student-ready", { studentSocketId: socket.id });
  });

  socket.on("webrtc-host-ready", ({ roomId }) => {
    if (!roomId) return;
    socket.to(roomId).emit("webrtc-host-ready", { hostSocketId: socket.id });
  });

  socket.on("webrtc-offer", ({ targetSocketId, offer }) => {
    if (!targetSocketId || !offer) return;
    io.to(targetSocketId).emit("webrtc-offer", { fromSocketId: socket.id, offer });
  });

  socket.on("webrtc-answer", ({ targetSocketId, answer }) => {
    if (!targetSocketId || !answer) return;
    io.to(targetSocketId).emit("webrtc-answer", { fromSocketId: socket.id, answer });
  });

  socket.on("webrtc-ice-candidate", ({ targetSocketId, candidate }) => {
    if (!targetSocketId || !candidate) return;
    io.to(targetSocketId).emit("webrtc-ice-candidate", { fromSocketId: socket.id, candidate });
  });

  socket.on("live-chat-message", async ({ roomId, senderName, senderRole, message }) => {
    if (!roomId || !message?.trim()) return;
    const mod = await getOrLoadModeration(roomId);
    const uid = socket.data.userId;
    if (!socket.data.isHost && (mod?.chatLocked || (uid && mod?.mutedUsers.has(uid)))) {
      return;
    }
    io.to(roomId).emit("live-chat-message", {
      senderName: senderName || "Participant",
      senderRole: senderRole || "student",
      message: message.trim(),
      createdAt: new Date().toISOString(),
    });
  });

  socket.on("disconnect", () => {
    const rId = socket.data?.liveRoomId;
    if (rId) {
      roomRosters.get(rId)?.delete(socket.id);
      emitRoomState(rId);
    }
  });
});

// Start Server
const startServer = async () => {
  try {
    await connectDb();

    server.listen(port, () => {
      console.log(`Server running on port ${port}`);
    });
  } catch (error) {
    console.error("Database connection failed:", error);
    process.exit(1);
  }
};

startServer();
