import React, { useState } from "react";
import logo from "../assets/logo.jpg";
import { IoMdPerson } from "react-icons/io";
import { GiHamburgerMenu } from "react-icons/gi";
import { GiSplitCross } from "react-icons/gi";

import { useNavigate, useLocation } from "react-router-dom";
import { serverUrl } from "../App";
import axios from "axios";
import { toast } from "react-toastify";
import { useDispatch, useSelector } from "react-redux";
import { setUserData } from "../redux/userSlice";
import { HiMoon, HiSun, HiBell } from "react-icons/hi";
import { useTheme } from "../context/ThemeContext";
import { useLive } from "../context/LiveContext";

function Nav() {
  let [showHam, setShowHam] = useState(false);
  let [showPro, setShowPro] = useState(false);
  let navigate = useNavigate();
  let location = useLocation();
  let dispatch = useDispatch();
  let { userData } = useSelector((state) => state.user);
  const { theme, toggleTheme } = useTheme();
  const { activeLiveClasses, notifications, unreadCount, markAllRead } = useLive();
  const [showNotif, setShowNotif] = useState(false);

  const handleLogout = async () => {
    try {
      await axios.get(serverUrl + "/api/auth/logout", {
        withCredentials: true,
      });
      dispatch(setUserData(null));
      toast.success("LogOut Successfully");
      navigate("/");
    } catch (error) {
      // Fix: safely read error message without crashing if backend is unreachable
      dispatch(setUserData(null));
      navigate("/");
      console.log(error?.response?.data?.message || error.message);
    }
  };
  
  const isLoginPage = location.pathname === "/login";
  const isSignUpPage = location.pathname === "/signup";

  return (
    <nav className="w-full h-[72px] fixed top-0 left-0 flex items-center justify-between px-6 md:px-12 bg-slate-100/90 backdrop-blur-md border-b border-slate-300/80 z-50">
      <div className="flex items-center gap-8">
        <div 
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => navigate("/")}
        >
          <img
            src={logo}
            className="w-[40px] h-[40px] rounded-lg border border-gray-200 object-cover"
            alt="EliteCourses Logo"
          />
          <span className="font-black text-gray-900 text-lg tracking-tight hidden sm:block">
            Elite<span className="text-blue-600">Courses</span>
          </span>
        </div>
        <div className="hidden md:flex items-center gap-6">
          <span 
            className="text-gray-600 hover:text-blue-600 cursor-pointer font-medium"
            onClick={() => navigate("/allcourses")}
          >
            Courses
          </span>
          {userData?.role === "educator" && (
            <>
              <span 
                className="text-gray-600 hover:text-blue-600 cursor-pointer font-medium"
                onClick={() => navigate("/dashboard")}
              >
                Dashboard
              </span>
              <span 
                className="text-gray-600 hover:text-blue-600 cursor-pointer font-medium"
                onClick={() => navigate("/escalateddoubts")}
              >
                Doubts
              </span>
              <span 
                className="text-gray-600 hover:text-blue-600 cursor-pointer font-medium"
                onClick={() => navigate("/admin/ingest")}
              >
                Knowledge Base
              </span>
            </>
          )}
          {userData && userData.role !== "educator" && (
            <>
              <span 
                className="text-gray-600 hover:text-blue-600 cursor-pointer font-medium"
                onClick={() => navigate("/enrolledcourses")}
              >
                My Courses
              </span>
              <span 
                className="text-gray-600 hover:text-blue-600 cursor-pointer font-medium"
                onClick={() => navigate("/mydoubts")}
              >
                My Doubts
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotif((prev) => !prev);
              markAllRead();
            }}
            title="Live Class Notifications"
            aria-label="Notifications"
            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 flex items-center justify-center text-gray-600 dark:text-slate-200 hover:bg-gray-50 cursor-pointer shadow-xs relative"
          >
            <HiBell size={18} />
            {(unreadCount > 0 || activeLiveClasses.length > 0) && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                {unreadCount || activeLiveClasses.length}
              </span>
            )}
          </button>

          {showNotif && (
            <div className="absolute top-[calc(100%+12px)] right-0 w-72 bg-white rounded-2xl border border-gray-100 shadow-xl p-3 z-50 space-y-2">
              <div className="flex items-center justify-between px-1 pb-2 border-b border-gray-100">
                <span className="text-xs font-bold text-gray-900">Live Notifications</span>
                {activeLiveClasses.length > 0 && (
                  <span className="text-[10px] font-bold text-red-500 uppercase">
                    {activeLiveClasses.length} Live Now
                  </span>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-4">No live classes right now.</p>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-1.5">
                  {notifications.slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setShowNotif(false);
                        navigate(`/live/${n.roomId}`);
                      }}
                      className="w-full text-left p-2.5 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-bold text-gray-900">{n.title}</p>
                      <p className="text-[11px] text-gray-500 line-clamp-1">{n.subtitle}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
          aria-label="Toggle theme"
          className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 flex items-center justify-center text-gray-600 dark:text-amber-400 hover:bg-gray-50 cursor-pointer shadow-xs"
        >
          {theme === "dark" ? <HiSun size={18} /> : <HiMoon size={18} />}
        </button>
        {!userData ? (
          <div className="flex items-center gap-3">
            {!isLoginPage && (
              <button
                className="text-gray-600 hover:text-gray-900 font-medium px-4 py-2"
                onClick={() => navigate("/login")}
              >
                Log in
              </button>
            )}
            {!isSignUpPage && (
              <button
                className="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-medium hover:bg-blue-700 transition-colors shadow-sm"
                onClick={() => navigate("/signup")}
              >
                Get Started
              </button>
            )}
          </div>
        ) : (
          <div className="relative">
            <div
              className="w-10 h-10 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center cursor-pointer overflow-hidden hover:ring-2 hover:ring-blue-100 transition-all"
              onClick={() => setShowPro((prev) => !prev)}
            >
              {userData.photoUrl ? (
                <img
                  src={userData.photoUrl}
                  className="w-full h-full object-cover"
                  alt={userData.name}
                />
              ) : (
                <span className="text-gray-600 font-semibold">
                  {userData?.name?.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            
            {showPro && (
              <div className="absolute top-[calc(100%+12px)] right-0 w-48 bg-white rounded-xl border border-gray-100 shadow-xl py-2 z-50">
                <div 
                  className="px-4 py-2 hover:bg-gray-50 cursor-pointer text-gray-700 font-medium"
                  onClick={() => { navigate("/profile"); setShowPro(false); }}
                >
                  Profile
                </div>
                <div 
                  className="px-4 py-2 hover:bg-gray-50 cursor-pointer text-gray-700 font-medium"
                  onClick={() => { navigate("/enrolledcourses"); setShowPro(false); }}
                >
                  My Courses
                </div>
                <div className="h-px bg-gray-100 my-1"></div>
                <div 
                  className="px-4 py-2 hover:bg-gray-50 cursor-pointer text-red-600 font-medium"
                  onClick={() => { handleLogout(); setShowPro(false); }}
                >
                  Log Out
                </div>
              </div>
            )}
          </div>
        )}
        
        <button 
          className="md:hidden p-2 text-gray-600"
          onClick={() => setShowHam(true)}
        >
          <GiHamburgerMenu size={24} />
        </button>
      </div>

      {/* Mobile Menu */}
      {showHam && (
        <div className="fixed inset-0 bg-white z-[60] flex flex-col p-6">
          <div className="flex items-center justify-between mb-8">
            <img src={logo} className="w-10 h-10 rounded-lg" alt="" />
            <button onClick={() => setShowHam(false)} className="p-2 text-gray-600">
              <GiSplitCross size={24} />
            </button>
          </div>
          
          <div className="flex flex-col gap-4">
            <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/allcourses"); setShowHam(false); }}>Courses</span>
            {userData?.role === "educator" && (
              <>
                <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/dashboard"); setShowHam(false); }}>Dashboard</span>
                <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/escalateddoubts"); setShowHam(false); }}>Doubts</span>
                <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/admin/ingest"); setShowHam(false); }}>Knowledge Base</span>
              </>
            )}
            {userData && userData.role !== "educator" && (
              <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/mydoubts"); setShowHam(false); }}>My Doubts</span>
            )}
            <div className="h-px bg-gray-100 my-2"></div>
            {userData && (
              <>
                <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/profile"); setShowHam(false); }}>Profile</span>
                <span className="text-xl font-semibold text-gray-900 py-2" onClick={() => { navigate("/enrolledcourses"); setShowHam(false); }}>My Courses</span>
                <div className="h-px bg-gray-100 my-2"></div>
              </>
            )}
            {!userData ? (
              <button 
                className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold text-lg"
                onClick={() => { navigate("/login"); setShowHam(false); }}
              >
                Log In
              </button>
            ) : (
              <button 
                className="w-full bg-red-50 text-red-600 py-4 rounded-xl font-bold text-lg"
                onClick={() => { handleLogout(); setShowHam(false); }}
              >
                Log Out
              </button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}

export default Nav;
