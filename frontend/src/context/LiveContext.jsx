import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import axios from "axios";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { serverUrl } from "../App";

const LiveContext = createContext({
  activeLiveClasses: [],
  notifications: [],
  unreadCount: 0,
  markAllRead: () => {},
  socket: null,
});

export const LiveProvider = ({ children }) => {
  const [activeLiveClasses, setActiveLiveClasses] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const socketRef = useRef(null);
  const prevUserIdRef = useRef(userData?._id);
  const navigate = useNavigate();
  const { userData } = useSelector((state) => state.user);

  // Fetch active live classes for the logged-in user (enrolled courses / host only)
  useEffect(() => {
    if (!userData?._id) {
      setActiveLiveClasses([]);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    const fetchActive = async () => {
      try {
        const res = await axios.get(`${serverUrl}/api/live/active`, {
          withCredentials: true,
          timeout: 10000,
        });
        const list = res.data?.liveClasses || [];
        setActiveLiveClasses(list);
        setNotifications(
          list.map((lc) => ({
            id: lc.roomId,
            title: `${lc.educatorName} is LIVE`,
            subtitle: `${lc.courseTitle}: ${lc.title}`,
            roomId: lc.roomId,
            createdAt: lc.startedAt,
          }))
        );
        setUnreadCount(list.length);
      } catch {
        // silent fail if backend is waking up
      }
    };
    fetchActive();
  }, [userData?._id]);

  // Re-authenticate socket handshake ONLY when user actually logs in or logs out
  useEffect(() => {
    const currentId = userData?._id;
    if (prevUserIdRef.current !== currentId) {
      prevUserIdRef.current = currentId;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current.connect();
      }
    }
  }, [userData?._id]);

  useEffect(() => {
    const socket = io(serverUrl, {
      withCredentials: true,
      transports: ["polling", "websocket"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      if (userData?._id) {
        socket.emit("register-user", userData._id);
      }
    });

    socket.on("live-class-started", (liveClass) => {
      if (!liveClass?.roomId) return;
      setActiveLiveClasses((prev) => [
        liveClass,
        ...prev.filter((item) => item.roomId !== liveClass.roomId),
      ]);
      setNotifications((prev) => [
        {
          id: `${liveClass.roomId}-${Date.now()}`,
          title: `🔴 ${liveClass.educatorName} started a Live Class`,
          subtitle: `${liveClass.courseTitle} — ${liveClass.title}`,
          roomId: liveClass.roomId,
          createdAt: liveClass.startedAt || new Date().toISOString(),
        },
        ...prev,
      ]);
      setUnreadCount((prev) => prev + 1);

      toast.info(
        <div
          onClick={() => navigate(`/live/${liveClass.roomId}`)}
          className="cursor-pointer"
        >
          <p className="font-bold text-sm">🔴 {liveClass.educatorName} is LIVE!</p>
          <p className="text-xs opacity-90">{liveClass.courseTitle}: {liveClass.title}</p>
          <p className="text-xs font-bold underline mt-1">Click to Join Live Class →</p>
        </div>,
        { autoClose: 10000 }
      );
    });

    socket.on("live-class-ended", ({ roomId }) => {
      if (!roomId) return;
      setActiveLiveClasses((prev) => prev.filter((item) => item.roomId !== roomId));
    });

    socket.on("live-recording-published", ({ courseTitle, lectureTitle }) => {
      toast.success(`📹 New recorded class added to ${courseTitle}: ${lectureTitle}`);
    });

    return () => {
      socket.disconnect();
    };
  }, [navigate]);

  const markAllRead = () => setUnreadCount(0);

  return (
    <LiveContext.Provider
      value={{
        activeLiveClasses,
        notifications,
        unreadCount,
        markAllRead,
        socket: socketRef.current,
      }}
    >
      {children}
    </LiveContext.Provider>
  );
};

export const useLive = () => useContext(LiveContext);
