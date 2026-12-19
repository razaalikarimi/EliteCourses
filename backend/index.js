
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
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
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
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cookieParser());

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

io.on("connection", (socket) => {
  socket.on("register-user", (userId) => {
    if (userId) {
      socket.join(`user:${userId}`);
    }
  });

  const emitRoomCount = (roomId) => {
    const count = io.sockets.adapter.rooms.get(roomId)?.size || 0;
    io.to(roomId).emit("room-participants", { roomId, count });
  };

  socket.on("join-live-room", (roomId) => {
    if (!roomId) return;
    socket.join(roomId);
    socket.data.liveRoomId = roomId;
    emitRoomCount(roomId);
  });

  socket.on("leave-live-room", (roomId) => {
    if (!roomId) return;
    socket.leave(roomId);
    emitRoomCount(roomId);
  });

  socket.on("raise-hand", ({ roomId, userId, studentName }) => {
    if (!roomId || !studentName) return;
    io.to(roomId).emit("hand-raised", { userId, studentName, raisedAt: new Date().toISOString() });
  });

  socket.on("clear-hand", ({ roomId, userId }) => {
    if (!roomId) return;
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

  socket.on("live-chat-message", ({ roomId, senderName, senderRole, message }) => {
    if (!roomId || !message?.trim()) return;
    io.to(roomId).emit("live-chat-message", {
      senderName: senderName || "Participant",
      senderRole: senderRole || "student",
      message: message.trim(),
      createdAt: new Date().toISOString(),
    });
  });

  socket.on("disconnect", () => {
    if (socket.data?.liveRoomId) {
      emitRoomCount(socket.data.liveRoomId);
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
