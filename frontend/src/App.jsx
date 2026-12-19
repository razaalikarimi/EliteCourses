import React, { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useSelector } from "react-redux";
import { ToastContainer } from "react-toastify";

import Home from "./pages/Home";
import ScrollToTop from "./components/ScrollToTop";

import getCurrentUser from "./customHooks/getCurrentUser";
import getCouseData from "./customHooks/getCouseData";
import getCreatorCourseData from "./customHooks/getCreatorCourseData";
import getAllReviews from "./customHooks/getAllReviews";

const NewDashboard = lazy(() => import("./pages/NewDashboard"));
const Login = lazy(() => import("./pages/Login"));
const SignUp = lazy(() => import("./pages/SignUp"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Profile = lazy(() => import("./pages/Profile"));
const EditProfile = lazy(() => import("./pages/EditProfile"));
const AllCouses = lazy(() => import("./pages/AllCouses"));
const ViewCourse = lazy(() => import("./pages/ViewCourse"));
const EnrolledCourse = lazy(() => import("./pages/EnrolledCourse"));
const ViewLecture = lazy(() => import("./pages/ViewLecture"));
const SearchWithAi = lazy(() => import("./pages/SearchWithAi"));
const MyDoubts = lazy(() => import("./pages/MyDoubts"));

const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const Courses = lazy(() => import("./pages/admin/Courses"));
const AddCourses = lazy(() => import("./pages/admin/AddCourses"));
const CreateCourse = lazy(() => import("./pages/admin/CreateCourse"));
const CreateLecture = lazy(() => import("./pages/admin/CreateLecture"));
const EditLecture = lazy(() => import("./pages/admin/EditLecture"));
const EscalatedDoubts = lazy(() => import("./pages/admin/EscalatedDoubts"));
const Ingest = lazy(() => import("./pages/admin/Ingest"));
const LiveClassroom = lazy(() => import("./pages/LiveClassroom"));
const FloatingChat = lazy(() => import("./components/FloatingChat"));

export const serverUrl = import.meta.env.MODE === "development" ? `http://${window.location.hostname}:8000` : "https://elitecoursesb.onrender.com";

const PageLoader = () => (
  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", background: "#0f0f1a" }}>
    <div style={{ textAlign: "center" }}>
      <div style={{ width: "40px", height: "40px", border: "4px solid rgba(255,255,255,0.1)", borderTopColor: "#8b5cf6", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { userData, isAuthLoading } = useSelector((state) => state.user);
  if (isAuthLoading) return <PageLoader />;
  return userData ? children : <Navigate to="/signup" />;
};

const EducatorRoute = ({ children }) => {
  const { userData, isAuthLoading } = useSelector((state) => state.user);
  if (isAuthLoading) return <PageLoader />;
  return userData?.role === "educator" ? children : <Navigate to="/" />;
};

function App() {
  const { userData } = useSelector((state) => state.user);

  // global data loaders
  getCurrentUser();
  getCouseData();
  getCreatorCourseData();
  getAllReviews();

  return (
    <>
      <ToastContainer />
      <ScrollToTop />

      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public / Home */}
          <Route
            path="/"
            element={
              userData ? (
                userData.role === "educator" ? (
                  <Dashboard />
                ) : (
                  <NewDashboard />
                )
              ) : (
                <Home />
              )
            }
          />
          {/* BUG 8 FIX: Redirect logged-in users away from /login */}
          <Route path="/login" element={!userData ? <Login /> : <Navigate to="/" />} />
          <Route
            path="/signup"
            element={!userData ? <SignUp /> : <Navigate to="/" />}
          />
          <Route path="/forgotpassword" element={<ForgotPassword />} />

          {/* User Protected */}
          <Route
            path="/profile"
            element={<ProtectedRoute><Profile /></ProtectedRoute>}
          />
          <Route
            path="/editprofile"
            element={<ProtectedRoute><EditProfile /></ProtectedRoute>}
          />
          <Route
            path="/allcourses"
            element={<AllCouses />}
          />
          <Route
            path="/viewcourse/:courseId"
            element={<ViewCourse />}
          />
          <Route
            path="/enrolledcourses"
            element={<ProtectedRoute><EnrolledCourse /></ProtectedRoute>}
          />
          <Route
            path="/viewlecture/:courseId"
            element={<ProtectedRoute><ViewLecture /></ProtectedRoute>}
          />
          <Route
            path="/searchwithai"
            element={<SearchWithAi />}
          />
          <Route
            path="/mydoubts"
            element={<ProtectedRoute><MyDoubts /></ProtectedRoute>}
          />

          {/* Educator Protected */}
          {/* BUG 9 FIX: Redirect unauthorized users to / (home) instead of /signup to avoid confusing UX */}
          <Route
            path="/dashboard"
            element={<EducatorRoute><Dashboard /></EducatorRoute>}
          />
          <Route
            path="/courses"
            element={<EducatorRoute><Courses /></EducatorRoute>}
          />
          <Route
            path="/addcourses/:courseId"
            element={<EducatorRoute><AddCourses /></EducatorRoute>}
          />
          <Route
            path="/createcourses"
            element={<EducatorRoute><CreateCourse /></EducatorRoute>}
          />
          <Route
            path="/createlecture/:courseId"
            element={<EducatorRoute><CreateLecture /></EducatorRoute>}
          />
          <Route
            path="/editlecture/:courseId/:lectureId"
            element={<EducatorRoute><EditLecture /></EducatorRoute>}
          />
          <Route
            path="/escalateddoubts"
            element={<EducatorRoute><EscalatedDoubts /></EducatorRoute>}
          />
          <Route
            path="/admin/ingest"
            element={<EducatorRoute><Ingest /></EducatorRoute>}
          />
          <Route
            path="/live/:roomId"
            element={<LiveClassroom />}
          />
        </Routes>
        <FloatingChat />
      </Suspense>
    </>
  );
}

export default App;
