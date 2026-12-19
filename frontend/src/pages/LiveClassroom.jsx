import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import { toast } from "react-toastify";
import { FaArrowLeftLong } from "react-icons/fa6";
import { HiPaperAirplane, HiVideoCamera, HiStop } from "react-icons/hi";
import Nav from "../components/Nav";
import { serverUrl } from "../App";
import { useLive } from "../context/LiveContext";

function LiveClassroom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { userData } = useSelector((state) => state.user);
  const { socket } = useLive();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ending, setEnding] = useState(false);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const chatEndRef = useRef(null);

  useEffect(() => {
    const fetchSession = async () => {
      try {
        const res = await axios.get(`${serverUrl}/api/live/room/${roomId}`);
        setSession(res.data?.liveClass || null);
      } catch {
        setSession(null);
      } finally {
        setLoading(false);
      }
    };
    fetchSession();
  }, [roomId]);

  useEffect(() => {
    if (!socket || !roomId) return;
    socket.emit("join-live-room", roomId);

    const handleMsg = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };
    const handleEnd = (payload) => {
      if (payload?.roomId === roomId) {
        toast.info("This live class has ended.");
        setSession((prev) => (prev ? { ...prev, isLive: false } : prev));
      }
    };

    socket.on("live-chat-message", handleMsg);
    socket.on("live-class-ended", handleEnd);

    return () => {
      socket.emit("leave-live-room", roomId);
      socket.off("live-chat-message", handleMsg);
      socket.off("live-class-ended", handleEnd);
    };
  }, [socket, roomId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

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

  const handleEndLive = async () => {
    setEnding(true);
    try {
      await axios.post(`${serverUrl}/api/live/end/${roomId}`, {}, { withCredentials: true });
      toast.success("Live class ended");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to end live class");
    } finally {
      setEnding(false);
    }
  };

  const isHost = userData?._id && session?.educatorId && userData._id === session.educatorId;
  const displayName = encodeURIComponent(userData?.name || "Learner");
  const jitsiUrl = `https://meet.jit.si/${encodeURIComponent(roomId)}#config.prejoinPageEnabled=false&userInfo.displayName="${displayName}"`;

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
        {/* Top Session Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="p-2 rounded-xl bg-gray-100 text-gray-600 hover:text-gray-900 cursor-pointer"
            >
              <FaArrowLeftLong />
            </button>
            <div>
              <div className="flex items-center gap-2">
                {session.isLive ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    LIVE
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-700 text-[10px] font-bold uppercase">
                    Ended
                  </span>
                )}
                <span className="text-xs font-bold text-blue-600">{session.courseTitle}</span>
              </div>
              <h1 className="text-lg md:text-xl font-bold text-gray-900 mt-0.5">{session.title}</h1>
              <p className="text-xs text-gray-500">Host: {session.educatorName}</p>
            </div>
          </div>

          {isHost && session.isLive && (
            <button
              onClick={handleEndLive}
              disabled={ending}
              className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <HiStop className="w-4 h-4" />
              {ending ? "Ending..." : "End Live Class"}
            </button>
          )}
        </div>

        {/* Video + Live Chat Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Live Video Frame */}
          <div className="lg:col-span-2 bg-black rounded-2xl overflow-hidden border border-gray-200 shadow-lg aspect-video">
            {session.isLive ? (
              <iframe
                title="EliteCourses Live Classroom"
                src={jitsiUrl}
                allow="camera; microphone; fullscreen; display-capture; autoplay"
                className="w-full h-full border-0"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 gap-2 p-6 text-center">
                <HiVideoCamera className="w-12 h-12 opacity-40" />
                <p className="font-bold text-white">This live class has ended</p>
                <p className="text-xs">Thank you for attending!</p>
              </div>
            )}
          </div>

          {/* Live Classroom Chat */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col h-[460px] lg:h-auto lg:min-h-[420px]">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-bold text-sm text-gray-900">Live Classroom Chat</h2>
              <span className="text-[11px] font-semibold text-emerald-500">Real-time</span>
            </div>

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
                placeholder="Type a message..."
                className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs outline-none focus:border-blue-400"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <HiPaperAirplane className="w-4 h-4 rotate-90" />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default LiveClassroom;
