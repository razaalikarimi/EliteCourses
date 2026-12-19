import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import axios from "axios";
import { toast } from "react-toastify";
import { FaArrowLeftLong } from "react-icons/fa6";
import {
  HiPaperAirplane,
  HiVideoCamera,
  HiStop,
  HiUsers,
  HiHand,
  HiUpload,
  HiLockClosed,
  HiCheckCircle,
  HiMicrophone,
  HiDesktopComputer,
} from "react-icons/hi";
import Nav from "../components/Nav";
import { serverUrl } from "../App";
import { useLive } from "../context/LiveContext";
import { setCourseData, setCreatorCourseData } from "../redux/courseSlice";

// Isolated timer so the parent LiveClassroom doesn't re-render every second
const RecordTimer = () => {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const m = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");
  return <span>{m}:{s}</span>;
};

const ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

function LiveClassroom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { userData } = useSelector((state) => state.user);
  const { socket } = useLive();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(null);
  const [ending, setEnding] = useState(false);

  // Real-time classroom state
  const [viewerCount, setViewerCount] = useState(1);
  const [participants, setParticipants] = useState([]);
  const [sidebarTab, setSidebarTab] = useState("chat"); // 'chat' | 'students'
  const [chatLocked, setChatLocked] = useState(false);
  const [handsLocked, setHandsLocked] = useState(false);
  const [mutedUserIds, setMutedUserIds] = useState([]);
  const [raisedHands, setRaisedHands] = useState([]);
  const [handRaisedByMe, setHandRaisedByMe] = useState(false);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const chatEndRef = useRef(null);

  // Native WebRTC Media state
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [streamReady, setStreamReady] = useState(false);
  const [remoteConnected, setRemoteConnected] = useState(false);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const peersRef = useRef({}); // { socketId: RTCPeerConnection }
  const studentPeerRef = useRef(null);

  // Recording & Publish-to-Course state
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState("");
  const [lectureTitle, setLectureTitle] = useState("");
  const [lectureDescription, setLectureDescription] = useState("");
  const [notesFile, setNotesFile] = useState(null);
  const [isPreviewFree, setIsPreviewFree] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [publishedSuccess, setPublishedSuccess] = useState(false);

  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordCanvasCleanupRef = useRef(null);

  const isHost = Boolean(
    userData?._id && session?.educatorId && userData._id === session.educatorId
  );

  // Fetch session with enrollment/auth check
  useEffect(() => {
    const fetchSession = async () => {
      try {
        const res = await axios.get(`${serverUrl}/api/live/room/${roomId}`, {
          withCredentials: true,
        });
        const lc = res.data?.liveClass || null;
        setSession(lc);
        if (lc?.title) {
          setLectureTitle(`[Recorded Live] ${lc.title}`);
        }
        setAccessDenied(null);
      } catch (err) {
        const status = err.response?.status;
        if (status === 401) {
          setAccessDenied({
            type: "auth",
            message: "Please log in to join this live class.",
          });
        } else if (status === 403) {
          setAccessDenied({
            type: "enroll",
            courseId: err.response?.data?.courseId,
            message:
              err.response?.data?.message ||
              "Please enroll in this course to attend the live class.",
          });
        } else {
          setSession(null);
        }
      } finally {
        setLoading(false);
      }
    };
    fetchSession();
  }, [roomId]);

  // Host: initialize camera + microphone stream
  const startHostMedia = useCallback(async () => {
    if (!isHost || !session?.isLive || localStreamRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 24 } },
        audio: true,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setStreamReady(true);
      socket?.emit("webrtc-host-ready", { roomId });
    } catch {
      toast.error("Could not access camera/microphone. Please allow permissions.");
    }
  }, [isHost, session?.isLive, socket, roomId]);

  useEffect(() => {
    if (isHost && session?.isLive) {
      startHostMedia();
    }
  }, [isHost, session?.isLive, startHostMedia]);

  // Cleanup all media & peer connections on unmount
  useEffect(() => {
    return () => {
      if (recordCanvasCleanupRef.current) {
        recordCanvasCleanupRef.current();
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      Object.values(peersRef.current).forEach((pc) => pc.close());
      peersRef.current = {};
      if (studentPeerRef.current) {
        studentPeerRef.current.close();
        studentPeerRef.current = null;
      }
    };
  }, []);

  // Socket.IO + Native WebRTC Signaling
  useEffect(() => {
    if (!socket || !roomId || !session) return;

    const joinRoomAndSignal = () => {
      socket.emit("join-live-room", {
        roomId,
        userId: userData?._id,
        name: userData?.name || "Participant",
        role: userData?.role || "student",
      });
      if (isHost && localStreamRef.current) {
        socket.emit("webrtc-host-ready", { roomId });
      } else if (!isHost && session.isLive) {
        socket.emit("webrtc-student-ready", { roomId });
      }
    };

    if (socket.connected) {
      joinRoomAndSignal();
    }
    socket.on("connect", joinRoomAndSignal);

    const createOfferForStudent = async (studentSocketId) => {
      if (!localStreamRef.current) return;
      if (peersRef.current[studentSocketId]) {
        peersRef.current[studentSocketId].close();
      }
      const pc = new RTCPeerConnection(ICE_SERVERS);
      peersRef.current[studentSocketId] = pc;

      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("webrtc-ice-candidate", {
            targetSocketId: studentSocketId,
            candidate: e.candidate,
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit("webrtc-offer", { targetSocketId: studentSocketId, offer });
    };

    const handleStudentReady = ({ studentSocketId }) => {
      if (isHost && localStreamRef.current) {
        createOfferForStudent(studentSocketId);
      }
    };

    const handleHostReady = () => {
      if (!isHost) {
        socket.emit("webrtc-student-ready", { roomId });
      }
    };

    const handleOffer = async ({ fromSocketId, offer }) => {
      if (isHost) return;
      if (studentPeerRef.current) {
        studentPeerRef.current.close();
      }
      const pc = new RTCPeerConnection(ICE_SERVERS);
      studentPeerRef.current = pc;

      pc.ontrack = (e) => {
        if (remoteVideoRef.current && e.streams[0]) {
          remoteVideoRef.current.srcObject = e.streams[0];
          setRemoteConnected(true);
        }
      };

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("webrtc-ice-candidate", {
            targetSocketId: fromSocketId,
            candidate: e.candidate,
          });
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit("webrtc-answer", { targetSocketId: fromSocketId, answer });
    };

    const handleAnswer = async ({ fromSocketId, answer }) => {
      const pc = peersRef.current[fromSocketId];
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
    };

    const handleIceCandidate = async ({ fromSocketId, candidate }) => {
      try {
        if (isHost) {
          const pc = peersRef.current[fromSocketId];
          if (pc) await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else if (studentPeerRef.current) {
          await studentPeerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch {
        // ignore stale ICE candidates
      }
    };

    const handleMsg = (msg) => setMessages((prev) => [...prev, msg]);
    const handleCount = (payload) => {
      if (payload?.roomId === roomId) setViewerCount(payload.count || 1);
    };
    const handleRoster = (payload) => {
      if (payload?.roomId === roomId && Array.isArray(payload.participants)) {
        setParticipants(payload.participants);
      }
    };
    const handleModeration = (payload) => {
      if (payload?.roomId !== roomId) return;
      setChatLocked(Boolean(payload.chatLocked));
      setHandsLocked(Boolean(payload.handsLocked));
      setMutedUserIds(Array.isArray(payload.mutedUserIds) ? payload.mutedUserIds : []);
    };
    const handleHandRaised = (hand) => {
      setRaisedHands((prev) => [hand, ...prev.filter((h) => h.userId !== hand.userId)]);
    };
    const handleHandCleared = ({ userId }) => {
      setRaisedHands((prev) => prev.filter((h) => h.userId !== userId));
      if (userId === userData?._id) setHandRaisedByMe(false);
    };
    const handleAllHandsCleared = () => {
      setRaisedHands([]);
      setHandRaisedByMe(false);
    };
    const handleKicked = (payload) => {
      if (payload?.roomId === roomId) {
        toast.error(payload.reason || "You were removed from the live class by the host.");
        navigate("/");
      }
    };
    const handleEnd = (payload) => {
      if (payload?.roomId === roomId) {
        toast.info("This live class has ended.");
        setSession((prev) => (prev ? { ...prev, isLive: false } : prev));
        setRemoteConnected(false);
      }
    };

    socket.on("webrtc-student-ready", handleStudentReady);
    socket.on("webrtc-host-ready", handleHostReady);
    socket.on("webrtc-offer", handleOffer);
    socket.on("webrtc-answer", handleAnswer);
    socket.on("webrtc-ice-candidate", handleIceCandidate);
    socket.on("live-chat-message", handleMsg);
    socket.on("room-participants", handleCount);
    socket.on("room-roster", handleRoster);
    socket.on("room-moderation-state", handleModeration);
    socket.on("hand-raised", handleHandRaised);
    socket.on("hand-cleared", handleHandCleared);
    socket.on("all-hands-cleared", handleAllHandsCleared);
    socket.on("kicked-from-live", handleKicked);
    socket.on("live-class-ended", handleEnd);

    return () => {
      socket.off("connect", joinRoomAndSignal);
      socket.emit("leave-live-room", roomId);
      socket.off("webrtc-student-ready", handleStudentReady);
      socket.off("webrtc-host-ready", handleHostReady);
      socket.off("webrtc-offer", handleOffer);
      socket.off("webrtc-answer", handleAnswer);
      socket.off("webrtc-ice-candidate", handleIceCandidate);
      socket.off("live-chat-message", handleMsg);
      socket.off("room-participants", handleCount);
      socket.off("room-roster", handleRoster);
      socket.off("room-moderation-state", handleModeration);
      socket.off("hand-raised", handleHandRaised);
      socket.off("hand-cleared", handleHandCleared);
      socket.off("all-hands-cleared", handleAllHandsCleared);
      socket.off("kicked-from-live", handleKicked);
      socket.off("live-class-ended", handleEnd);
    };
  }, [socket, roomId, session, isHost, userData?._id, userData?.name, userData?.role, navigate]);

  // Student: retry webrtc-student-ready every 3s until live stream connects
  useEffect(() => {
    if (!socket || !roomId || !session?.isLive || isHost || remoteConnected) return;
    const retryId = setInterval(() => {
      if (socket.connected) {
        socket.emit("webrtc-student-ready", { roomId });
      }
    }, 3000);
    return () => clearInterval(retryId);
  }, [socket, roomId, session?.isLive, isHost, remoteConnected]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Host Media Controls
  const toggleMic = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()?.[0];
    if (!audioTrack) return;
    audioTrack.enabled = !audioTrack.enabled;
    setMicEnabled(audioTrack.enabled);
  };

  const toggleCam = () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()?.[0];
    if (!videoTrack) return;
    videoTrack.enabled = !videoTrack.enabled;
    setCamEnabled(videoTrack.enabled);
  };

  const replaceVideoTrackForPeers = async (newTrack) => {
    Object.values(peersRef.current).forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (sender) sender.replaceTrack(newTrack);
    });
  };

  const toggleScreenShare = async () => {
    if (!localStreamRef.current) return;
    if (!isScreenSharing) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        const screenTrack = screenStream.getVideoTracks()[0];
        const oldTrack = localStreamRef.current.getVideoTracks()[0];
        if (oldTrack) oldTrack.stop();

        localStreamRef.current.removeTrack(oldTrack);
        localStreamRef.current.addTrack(screenTrack);
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
        await replaceVideoTrackForPeers(screenTrack);
        setIsScreenSharing(true);

        screenTrack.onended = () => {
          switchBackToCamera();
        };
      } catch {
        toast.info("Screen sharing cancelled.");
      }
    } else {
      await switchBackToCamera();
    }
  };

  const switchBackToCamera = async () => {
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      const camTrack = camStream.getVideoTracks()[0];
      const oldTrack = localStreamRef.current?.getVideoTracks()?.[0];
      if (oldTrack) oldTrack.stop();

      if (localStreamRef.current) {
        if (oldTrack) localStreamRef.current.removeTrack(oldTrack);
        localStreamRef.current.addTrack(camTrack);
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
        await replaceVideoTrackForPeers(camTrack);
      }
      setIsScreenSharing(false);
    } catch {
      setIsScreenSharing(false);
    }
  };

  const sendChat = (e) => {
    e?.preventDefault();
    if (!chatInput.trim() || !socket) return;
    socket.emit("live-chat-message", {
      roomId,
      senderName: userData?.name || "Student",
      senderRole: userData?.role || "student",
      message: chatInput.trim(),
    });
    setChatInput("");
  };

  const handleToggleHand = () => {
    if (!socket || !userData?._id) return;
    if (handRaisedByMe) {
      socket.emit("clear-hand", { roomId, userId: userData._id });
      setHandRaisedByMe(false);
    } else {
      socket.emit("raise-hand", {
        roomId,
        userId: userData._id,
        studentName: userData.name || "Student",
      });
      setHandRaisedByMe(true);
      toast.info("Hand raised! The host has been notified.");
    }
  };

  // Record ONLY the clean classroom stream (no browser tabs or Windows taskbar)
  // Using an offscreen canvas ensures camera <-> screen-share switches never cut the recording
  const handleStartRecording = async () => {
    try {
      if (!localVideoRef.current || !localStreamRef.current) {
        return toast.error("Please enable your camera or screen share first.");
      }

      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 540;
      const ctx = canvas.getContext("2d");

      let animActive = true;
      let rafId = null;
      const drawFrame = () => {
        if (!animActive) return;
        const video = localVideoRef.current;
        if (video && video.readyState >= 2) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          // Preserve aspect ratio inside 16:9 canvas
          const vw = video.videoWidth || canvas.width;
          const vh = video.videoHeight || canvas.height;
          const scale = Math.min(canvas.width / vw, canvas.height / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          const dx = (canvas.width - dw) / 2;
          const dy = (canvas.height - dh) / 2;
          ctx.drawImage(video, dx, dy, dw, dh);
        }
        rafId = requestAnimationFrame(drawFrame);
      };
      drawFrame();

      const canvasStream = canvas.captureStream(24);
      const audioTracks = localStreamRef.current.getAudioTracks();
      const streamToRecord = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioTracks,
      ]);

      recordedChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";
      const recorder = new MediaRecorder(streamToRecord, {
        mimeType,
        videoBitsPerSecond: 1000000,
      });
      mediaRecorderRef.current = recorder;

      const cleanupCanvas = () => {
        animActive = false;
        if (rafId) cancelAnimationFrame(rafId);
        canvasStream.getTracks().forEach((t) => t.stop());
      };
      recordCanvasCleanupRef.current = cleanupCanvas;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        cleanupCanvas();
        recordCanvasCleanupRef.current = null;
        const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
        setRecordedBlob(blob);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
        setIsRecording(false);
        toast.success("Recording saved! Ready to publish to the course.");
      };

      recorder.start(5000);
      setIsRecording(true);
      toast.success("Clean classroom recording started!");
    } catch {
      toast.error("Could not start recording.");
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleEndLive = async () => {
    if (isRecording) handleStopRecording();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setEnding(true);
    try {
      await axios.post(`${serverUrl}/api/live/end/${roomId}`, {}, { withCredentials: true });
      setSession((prev) => (prev ? { ...prev, isLive: false } : prev));
      toast.success("Live class ended. Upload your recording below so missed students can watch!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to end live class");
    } finally {
      setEnding(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRecordedBlob(file);
    setRecordedPreviewUrl(URL.createObjectURL(file));
    setPublishedSuccess(false);
  };

  const handlePublishRecording = async (e) => {
    e.preventDefault();
    if (!recordedBlob) {
      return toast.error("Please record or select a video file first.");
    }
    setPublishing(true);
    setUploadProgress(0);
    try {
      // 1. Get short-lived Cloudinary signature from backend
      const sigRes = await axios.get(`${serverUrl}/api/live/upload-signature`, {
        withCredentials: true,
      });
      const { timestamp, signature, folder, cloudName, apiKey } = sigRes.data;

      // 2. Upload video directly to Cloudinary (bypasses Render proxy timeout)
      const cloudForm = new FormData();
      cloudForm.append("file", recordedBlob, recordedBlob.name || `${roomId}.webm`);
      cloudForm.append("api_key", apiKey);
      cloudForm.append("timestamp", String(timestamp));
      cloudForm.append("signature", signature);
      cloudForm.append("folder", folder);

      const cloudRes = await axios.post(
        `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
        cloudForm,
        {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const pct = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(pct);
            }
          },
        }
      );

      const rawUrl = cloudRes.data?.secure_url;
      if (!rawUrl) {
        throw new Error("Cloudinary did not return a video URL");
      }
      // Request MP4 delivery from Cloudinary so recorded WebM has exact duration & smooth seeking
      const uploadedUrl = rawUrl.includes("/video/upload/")
        ? rawUrl.replace("/video/upload/", "/video/upload/f_mp4/")
        : rawUrl;

      // 2b. Optionally upload lecture notes (PDF/DOC/PPT) directly to Cloudinary
      let uploadedNotesUrl = "";
      let uploadedNotesName = "";
      if (notesFile) {
        const notesForm = new FormData();
        notesForm.append("file", notesFile, notesFile.name);
        notesForm.append("api_key", apiKey);
        notesForm.append("timestamp", String(timestamp));
        notesForm.append("signature", signature);
        notesForm.append("folder", folder);

        const notesCloudRes = await axios.post(
          `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
          notesForm
        );
        uploadedNotesUrl = notesCloudRes.data?.secure_url || "";
        uploadedNotesName = notesFile.name;
      }

      // 3. Save lecture in MongoDB
      await axios.post(
        `${serverUrl}/api/live/publish/${roomId}`,
        {
          videoUrl: uploadedUrl,
          lectureTitle: lectureTitle.trim() || `[Recorded Live] ${session.title}`,
          description: lectureDescription.trim(),
          notesUrl: uploadedNotesUrl,
          notesName: uploadedNotesName,
          isPreviewFree,
        },
        { withCredentials: true }
      );

      // Refresh Redux courses so the new lecture immediately shows in course pages
      try {
        const [pubRes, creatorRes] = await Promise.all([
          axios.get(`${serverUrl}/api/course/getpublishedcoures`),
          axios.get(`${serverUrl}/api/course/getcreatorcourses`, { withCredentials: true }),
        ]);
        if (Array.isArray(pubRes.data)) dispatch(setCourseData(pubRes.data));
        if (Array.isArray(creatorRes.data)) dispatch(setCreatorCourseData(creatorRes.data));
      } catch {
        // non-fatal
      }

      if (recordedPreviewUrl) {
        URL.revokeObjectURL(recordedPreviewUrl);
      }
      setRecordedBlob(null);
      setRecordedPreviewUrl("");
      setNotesFile(null);
      setLectureDescription("");
      setUploadProgress(0);
      setPublishedSuccess(true);
      toast.success("Recording published to course curriculum!");
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Failed to upload recording");
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Nav />
        <div className="flex-1 flex items-center justify-center pt-20">
          <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Nav />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 pt-20 px-6 text-center max-w-md mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <HiLockClosed className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900">Access Restricted</h2>
          <p className="text-sm text-gray-500">{accessDenied.message}</p>
          {accessDenied.type === "auth" ? (
            <button
              onClick={() => navigate("/login")}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm cursor-pointer"
            >
              Log In to Join →
            </button>
          ) : (
            <button
              onClick={() =>
                navigate(accessDenied.courseId ? `/viewcourse/${accessDenied.courseId}` : "/allcourses")
              }
              className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm cursor-pointer"
            >
              View Course & Enroll →
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Nav />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 pt-20 px-6 text-center">
          <HiVideoCamera className="w-12 h-12 text-gray-400" />
          <h2 className="text-2xl font-bold text-gray-900">Live session not found</h2>
          <button
            onClick={() => navigate("/")}
            className="px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Nav />

      <main className="flex-1 max-w-7xl mx-auto w-full pt-24 pb-10 px-4 md:px-8 space-y-5">
        {/* Top Session Header & Live Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-xl bg-gray-100 text-gray-600 hover:text-gray-900 cursor-pointer"
            >
              <FaArrowLeftLong />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {session.isLive ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    LIVE
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-700 text-[10px] font-bold uppercase">
                    Ended
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 text-[11px] font-bold">
                  <HiUsers className="w-3.5 h-3.5" />
                  {viewerCount} in room
                </span>
                <span className="text-xs font-bold text-blue-600">{session.courseTitle}</span>
              </div>
              <h1 className="text-lg md:text-xl font-bold text-gray-900 mt-0.5">{session.title}</h1>
              <p className="text-xs text-gray-500">Host: {session.educatorName}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isHost && session.isLive && (
              <button
                onClick={handleToggleHand}
                disabled={handsLocked}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  handRaisedByMe
                    ? "bg-amber-500 text-white"
                    : "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                }`}
              >
                <HiHand className="w-4 h-4" />
                {handsLocked ? "Hands Disabled" : handRaisedByMe ? "Lower Hand" : "Raise Hand"}
              </button>
            )}

            {isHost && session.isLive && (
              <>
                {!isRecording ? (
                  <button
                    onClick={handleStartRecording}
                    className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                    Record Class
                  </button>
                ) : (
                  <button
                    onClick={handleStopRecording}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-2 cursor-pointer animate-pulse"
                  >
                    <HiStop className="w-4 h-4" />
                    Stop Recording (<RecordTimer />)
                  </button>
                )}

                <button
                  onClick={handleEndLive}
                  disabled={ending}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <HiStop className="w-4 h-4" />
                  {ending ? "Ending..." : "End Live Class"}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Host Raised Hands Bar */}
        {isHost && raisedHands.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5 mr-2">
              <HiHand className="w-4 h-4" /> Raised Hands ({raisedHands.length}):
            </span>
            {raisedHands.map((h) => (
              <button
                key={h.userId}
                onClick={() => socket?.emit("clear-hand", { roomId, userId: h.userId })}
                title="Click to acknowledge & clear"
                className="px-3 py-1 rounded-full bg-white border border-amber-300 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                {h.studentName} ✓
              </button>
            ))}
          </div>
        )}

        {/* Native WebRTC Video + Live Chat Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <div className="bg-black rounded-2xl overflow-hidden border border-gray-200 shadow-lg aspect-video relative">
              {session.isLive ? (
                isHost ? (
                  <>
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                    {!streamReady && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-300 gap-2 bg-black/80">
                        <HiVideoCamera className="w-10 h-10 opacity-60" />
                        <p className="text-sm font-bold">Starting your camera & microphone...</p>
                        <button
                          onClick={startHostMedia}
                          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Enable Camera & Mic
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      controls
                      className="w-full h-full object-contain bg-black"
                    />
                    {!remoteConnected && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-300 gap-2 bg-black/80 p-6 text-center">
                        <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
                        <p className="text-sm font-bold text-white">Connecting to {session.educatorName}'s live stream...</p>
                        <p className="text-xs text-gray-400">Video will appear automatically once the host's camera/screen is active.</p>
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 gap-2 p-6 text-center">
                  <HiVideoCamera className="w-12 h-12 opacity-40" />
                  <p className="font-bold text-white">This live class has ended</p>
                  {session.recordingUrl ? (
                    <button
                      onClick={() => {
                        const targetCourseId = session?.courseId?._id || session?.courseId;
                        if (targetCourseId) navigate(`/viewlecture/${targetCourseId}`);
                      }}
                      className="mt-2 px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Watch Recorded Lecture →
                    </button>
                  ) : (
                    <p className="text-xs">The recording will be available in the course curriculum soon.</p>
                  )}
                </div>
              )}
            </div>

            {/* Host Media Control Bar */}
            {isHost && session.isLive && (
              <div className="flex flex-wrap items-center justify-center gap-3 bg-white p-3 rounded-2xl border border-gray-100 shadow-sm">
                <button
                  onClick={toggleMic}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    micEnabled ? "bg-gray-100 text-gray-800" : "bg-red-600 text-white"
                  }`}
                >
                  <HiMicrophone className="w-4 h-4" />
                  {micEnabled ? "Mute Mic" : "Unmute Mic"}
                </button>
                <button
                  onClick={toggleCam}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    camEnabled ? "bg-gray-100 text-gray-800" : "bg-red-600 text-white"
                  }`}
                >
                  <HiVideoCamera className="w-4 h-4" />
                  {camEnabled ? "Turn Off Camera" : "Turn On Camera"}
                </button>
                <button
                  onClick={toggleScreenShare}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    isScreenSharing ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-800 hover:bg-blue-50 hover:text-blue-600"
                  }`}
                >
                  <HiDesktopComputer className="w-4 h-4" />
                  {isScreenSharing ? "Stop Screen Share" : "Share Screen"}
                </button>
                <button
                  onClick={() => socket?.emit("host-toggle-chat", { roomId, locked: !chatLocked })}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    chatLocked ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-800 hover:bg-amber-50"
                  }`}
                >
                  <HiLockClosed className="w-4 h-4" />
                  {chatLocked ? "Unlock Chat" : "Lock Chat"}
                </button>
                <button
                  onClick={() => socket?.emit("host-toggle-hands", { roomId, locked: !handsLocked })}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    handsLocked ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-800 hover:bg-amber-50"
                  }`}
                >
                  <HiHand className="w-4 h-4" />
                  {handsLocked ? "Allow Hands" : "Disable Hands"}
                </button>
              </div>
            )}
          </div>

          {/* Live Classroom Chat & Students Moderation Sidebar */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col h-[460px] lg:h-auto lg:min-h-[420px]">
            <div className="p-3 border-b border-gray-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSidebarTab("chat")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    sidebarTab === "chat" ? "bg-white text-gray-900 shadow-xs" : "text-gray-500"
                  }`}
                >
                  Chat
                </button>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => setSidebarTab("students")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      sidebarTab === "students" ? "bg-white text-gray-900 shadow-xs" : "text-gray-500"
                    }`}
                  >
                    Students ({participants.filter((p) => p.userId !== session.educatorId).length})
                  </button>
                )}
              </div>
              <span className="text-[11px] font-semibold text-emerald-500">
                {chatLocked ? "🔒 Locked" : "Real-time"}
              </span>
            </div>

            {sidebarTab === "students" && isHost ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {participants.filter((p) => p.userId !== session.educatorId).length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-8">No students in the room yet.</p>
                ) : (
                  participants
                    .filter((p) => p.userId !== session.educatorId)
                    .map((student) => {
                      const isMuted = mutedUserIds.includes(student.userId);
                      return (
                        <div
                          key={student.socketId}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-100"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate">{student.name}</p>
                            <p className="text-[10px] text-gray-400 uppercase">{isMuted ? "Muted" : "Active"}</p>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                socket?.emit("host-mute-student", {
                                  roomId,
                                  targetUserId: student.userId,
                                  muted: !isMuted,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                                isMuted
                                  ? "bg-amber-500 text-white"
                                  : "bg-white border border-gray-200 text-gray-700 hover:bg-amber-50"
                              }`}
                            >
                              {isMuted ? "Unmute" : "Mute"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                socket?.emit("host-kick-student", {
                                  roomId,
                                  targetSocketId: student.socketId,
                                  targetUserId: student.userId,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-8">
                      Say hi or ask a question during the live session!
                    </p>
                  ) : (
                    messages.map((m, i) => (
                      <div key={i} className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] font-bold ${m.senderRole === "educator" ? "text-amber-500" : "text-blue-500"}`}>
                            {m.senderName} {m.senderRole === "educator" ? "(Host)" : ""}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="text-xs text-gray-700 bg-gray-50 px-3 py-2 rounded-xl">{m.message}</p>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={sendChat} className="p-3 border-t border-gray-100 flex gap-2">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    disabled={!isHost && (chatLocked || mutedUserIds.includes(userData?._id))}
                    placeholder={
                      !isHost && chatLocked
                        ? "Chat is locked by host"
                        : !isHost && mutedUserIds.includes(userData?._id)
                        ? "You are muted by host"
                        : "Type a message..."
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs outline-none focus:border-blue-400 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || (!isHost && (chatLocked || mutedUserIds.includes(userData?._id)))}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <HiPaperAirplane className="w-4 h-4 rotate-90" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        {/* Post-Class Recording Uploader for Host Educator */}
        {isHost && (!session.isLive || recordedBlob) && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <HiUpload className="text-blue-600" />
                  Publish Recorded Class to Course
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Upload this session recording to <strong>{session.courseTitle}</strong> so students who missed the live class can watch it anytime.
                </p>
              </div>
              {publishedSuccess && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
                  <HiCheckCircle className="w-4 h-4" />
                  Published to Course!
                </span>
              )}
            </div>

            {publishedSuccess ? (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-emerald-800">
                    "{lectureTitle || session.title}" is now live in the course curriculum!
                  </p>
                  <p className="text-xs text-emerald-700">
                    Students who missed the live session can watch it right away.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPublishedSuccess(false)}
                    className="px-4 py-2 rounded-xl border border-emerald-300 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    Upload Another
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetCourseId = session?.courseId?._id || session?.courseId;
                      if (targetCourseId) navigate(`/viewlecture/${targetCourseId}`);
                    }}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                  >
                    View in Course →
                  </button>
                </div>
              </div>
            ) : (
              <>
                {recordedPreviewUrl && (
                  <video
                    src={recordedPreviewUrl}
                    controls
                    className="w-full max-w-2xl rounded-xl border border-gray-200 bg-black aspect-video"
                  />
                )}

                <form onSubmit={handlePublishRecording} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">Lecture Title in Course</label>
                    <input
                      type="text"
                      value={lectureTitle}
                      onChange={(e) => setLectureTitle(e.target.value)}
                      placeholder="e.g. [Recorded Live] React Hooks Masterclass"
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">
                      {recordedBlob ? "Replace Recording File (Optional)" : "Select Recorded Video (.mp4 / .webm)"}
                    </label>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={handleFileSelect}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">
                      Upload Lecture Notes PDF / DOC / PPT (Optional)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                      onChange={(e) => setNotesFile(e.target.files?.[0] || null)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs"
                    />
                    {notesFile && (
                      <p className="text-[11px] text-emerald-600 font-semibold">
                        Selected: {notesFile.name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-600">
                      Lecture Summary / Key Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={lectureDescription}
                      onChange={(e) => setLectureDescription(e.target.value)}
                      placeholder="Write key topics or instructions for students..."
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs resize-y"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPreviewFree}
                      onChange={(e) => setIsPreviewFree(e.target.checked)}
                    />
                    Make this recorded lecture free preview
                  </label>

                  <div className="flex justify-end gap-3">
                    <button
                      type="submit"
                      disabled={publishing || !recordedBlob}
                      className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer flex items-center gap-2"
                    >
                      <HiUpload className="w-4 h-4" />
                      {publishing ? `Uploading... ${uploadProgress}%` : "Upload to Course Lectures"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default LiveClassroom;
