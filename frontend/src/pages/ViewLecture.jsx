import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import { FaPlayCircle, FaCheckCircle, FaAward, FaClipboardCheck, FaExpandAlt, FaCompressAlt, FaStickyNote } from 'react-icons/fa';
import { FaArrowLeftLong } from "react-icons/fa6";
import Nav from '../components/Nav';
import axios from 'axios';
import { serverUrl } from '../App';
import { toast } from 'react-toastify';

function ViewLecture() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { courseData } = useSelector((state) => state.course);
  const { userData } = useSelector((state) => state.user);

  // BUG-09 FIX: Support direct URL visit / hard refresh by falling back to API
  // Redux courseData may be empty on fresh page load
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Show Redux data immediately if available, then always refresh lectures from API
    const fromRedux = courseData?.find((c) => c._id === courseId);
    if (fromRedux) {
      setCourse(fromRedux);
      setLoading(false);
    }

    const fetchFreshCourse = async () => {
      try {
        const lectureResult = await axios.get(
          `${serverUrl}/api/course/getcourselecture/${courseId}`,
          { withCredentials: true }
        );
        if (lectureResult.data) {
          setCourse(lectureResult.data);
        }
      } catch (error) {
        if (!fromRedux) {
          console.error('Failed to load course:', error.message);
          setCourse(null);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchFreshCourse();
  }, [courseId, courseData]);

  const [selectedLecture, setSelectedLecture] = useState(null);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [notesBlobUrl, setNotesBlobUrl] = useState('');
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState('');
  const lectureNotesViewUrl =
    selectedLecture?._id && selectedLecture?.notesUrl
      ? `${serverUrl}/api/course/lecture-notes/${selectedLecture._id}`
      : '';
  const lectureNotesDownloadUrl = lectureNotesViewUrl ? `${lectureNotesViewUrl}?download=1` : '';
  const isPdfNotes =
    (selectedLecture?.notesName || selectedLecture?.notesUrl || '').toLowerCase().includes('.pdf');

  useEffect(() => {
    if (!showNotesModal || !lectureNotesViewUrl || !isPdfNotes) return;
    let cancelled = false;
    let objectUrl = '';

    const loadPdfPreview = async () => {
      setNotesLoading(true);
      setNotesError('');
      try {
        const res = await fetch(lectureNotesViewUrl);
        if (!res.ok) throw new Error('Failed to load PDF');
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        if (!cancelled) setNotesBlobUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setNotesError(err.message || 'Could not load PDF preview');
      } finally {
        if (!cancelled) setNotesLoading(false);
      }
    };

    loadPdfPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setNotesBlobUrl('');
    };
  }, [showNotesModal, lectureNotesViewUrl, isPdfNotes]);
  const storageKey = `elite_progress_${userData?._id || 'guest'}_${courseId}`;
  const [completedIds, setCompletedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(`elite_progress_${userData?._id || 'guest'}_${courseId}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Quiz & Certificate states
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizPassed, setQuizPassed] = useState(() => {
    try {
      return localStorage.getItem(`elite_quiz_passed_${userData?._id || 'guest'}_${courseId}`) === 'true';
    } catch {
      return false;
    }
  });
  const [showCertificate, setShowCertificate] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [noteText, setNoteText] = useState('');

  useEffect(() => {
    if (!selectedLecture?._id) {
      setNoteText('');
      return;
    }
    try {
      const saved = localStorage.getItem(`elite_note_${userData?._id || 'guest'}_${selectedLecture._id}`);
      setNoteText(saved || '');
    } catch {
      setNoteText('');
    }
  }, [selectedLecture?._id, userData?._id]);

  const handleSaveNote = (val) => {
    setNoteText(val);
    if (!selectedLecture?._id) return;
    try {
      localStorage.setItem(`elite_note_${userData?._id || 'guest'}_${selectedLecture._id}`, val);
    } catch {
      // ignore storage quota errors
    }
  };

  const toggleLectureComplete = (lectureId) => {
    if (!lectureId) return;
    setCompletedIds((prev) => {
      const next = prev.includes(lectureId) ? prev.filter((id) => id !== lectureId) : [...prev, lectureId];
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  const markLectureComplete = (lectureId) => {
    if (!lectureId) return;
    setCompletedIds((prev) => {
      if (prev.includes(lectureId)) return prev;
      const next = [...prev, lectureId];
      localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  };

  const handleOpenQuiz = async () => {
    setShowQuiz(true);
    if (quizQuestions.length > 0) return;
    setQuizLoading(true);
    try {
      const res = await axios.post(
        `${serverUrl}/api/ai/quiz`,
        {
          courseId,
          title: course?.title,
          category: course?.category,
          topics: course?.lectures?.map((l) => l.lectureTitle) || [],
        },
        { withCredentials: true, timeout: 25000 }
      );
      setQuizQuestions(res.data?.questions || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load quiz.');
      setShowQuiz(false);
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = () => {
    if (quizQuestions.length === 0) return;
    setQuizSubmitted(true);
    const correctCount = quizQuestions.reduce(
      (acc, q, idx) => (selectedAnswers[idx] === q.correctIndex ? acc + 1 : acc),
      0
    );
    const pct = Math.round((correctCount / quizQuestions.length) * 100);
    if (pct >= 60) {
      setQuizPassed(true);
      localStorage.setItem(`elite_quiz_passed_${userData?._id || 'guest'}_${courseId}`, 'true');
      toast.success(`Quiz passed with ${pct}%! Certificate unlocked.`);
    } else {
      toast.info(`You scored ${pct}%. Score 60% or higher to unlock your certificate.`);
    }
  };

  // Auto-select first lecture once course is loaded
  useEffect(() => {
    if (course?.lectures?.length > 0 && !selectedLecture) {
      setSelectedLecture(course.lectures[0]);
    }
  }, [course]);

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Nav />
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4 text-gray-400">
            <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
            <p className="font-medium text-sm">Loading course...</p>
          </div>
        </div>
      </div>
    );
  }

  // Course not found
  if (!course) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <Nav />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-4">
            <p className="text-2xl font-bold text-gray-900">Course not found</p>
            <p className="text-gray-500 font-medium">This course may not be available or you may not be enrolled.</p>
            <button
              onClick={() => navigate('/enrolledcourses')}
              className="px-6 py-3 bg-gray-900 text-white rounded-xl font-bold hover:bg-gray-800 transition-all"
            >
              ← My Courses
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Nav />
      
      <main className={`flex-1 max-w-7xl mx-auto w-full pt-32 pb-12 px-6 md:px-12 flex flex-col ${theaterMode ? '' : 'lg:flex-row'} gap-8`}>
        {/* Left - Video & Info */}
        <div className="flex-1 space-y-8">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-4">
              <button 
                onClick={() => navigate(-1)}
                className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors font-medium text-sm"
              >
                <FaArrowLeftLong /> Back to course
              </button>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 leading-tight">
                {course?.title}
              </h1>
              <div className="flex items-center gap-4 text-sm font-bold text-gray-400 uppercase tracking-wider">
                <span>{course?.category}</span>
                <span>•</span>
                <span>{course?.level || 'All Levels'}</span>
              </div>
            </div>
            <button
              onClick={() => setTheaterMode((prev) => !prev)}
              title={theaterMode ? 'Exit Theater Mode' : 'Theater Mode'}
              className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-600 hover:border-blue-300 hover:text-blue-600 shadow-xs transition-all cursor-pointer"
            >
              {theaterMode ? <FaCompressAlt size={12} /> : <FaExpandAlt size={12} />}
              {theaterMode ? 'Default View' : 'Theater Mode'}
            </button>
          </div>

          <div
            className="aspect-video bg-black rounded-3xl overflow-hidden shadow-2xl shadow-blue-100/50 border border-gray-100 relative select-none"
            onContextMenu={(e) => e.preventDefault()}
          >
            {selectedLecture?.videoUrl ? (
              <>
                <video
                  key={selectedLecture._id}
                  src={selectedLecture.videoUrl}
                  controls
                  autoPlay
                  controlsList="nodownload"
                  disablePictureInPicture
                  onContextMenu={(e) => e.preventDefault()}
                  onEnded={() => markLectureComplete(selectedLecture._id)}
                  className="w-full h-full object-cover"
                  crossOrigin="anonymous"
                />
                {userData?.email && (
                  <div className="pointer-events-none select-none absolute top-4 right-5 text-[11px] font-semibold text-white/25 tracking-wider">
                    {userData.email}
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-400">
                <FaPlayCircle size={48} className="opacity-30" />
                <span className="font-medium">Select a lecture to start watching</span>
              </div>
            )}
          </div>

          <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-gray-900">
                {selectedLecture?.lectureTitle || 'Choose a lecture from the curriculum →'}
              </h2>
              {selectedLecture?._id && (
                <button
                  onClick={() => toggleLectureComplete(selectedLecture._id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    completedIds.includes(selectedLecture._id)
                      ? 'bg-green-50 text-green-700 border border-green-200'
                      : 'bg-gray-100 text-gray-700 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  <FaCheckCircle size={14} />
                  {completedIds.includes(selectedLecture._id) ? 'Completed' : 'Mark as Complete'}
                </button>
              )}
            </div>
            <p className="text-gray-600 leading-relaxed font-medium">
              This lecture is part of the <span className="text-blue-600 font-bold">{course?.category}</span> track.{' '}
              {selectedLecture?.description || "In this session, we'll go through the core concepts of this topic."}
            </p>
            {selectedLecture?.notesUrl && (
              <div className="mt-4 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-gray-500">
                  Teacher Notes: <span className="text-gray-900 font-bold">{selectedLecture.notesName || 'Lecture Notes'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowNotesModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition cursor-pointer"
                  >
                    👁️ View Notes
                  </button>
                  <a
                    href={lectureNotesDownloadUrl}
                    download={selectedLecture.notesName || 'lecture-notes.pdf'}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm"
                  >
                    📄 Download Notes
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Lecture Personal Notes */}
          {selectedLecture?._id && (
            <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
                  <FaStickyNote className="text-amber-500" />
                  My Lecture Notes
                </div>
                <span className="text-[11px] font-medium text-gray-400">Auto-saved locally</span>
              </div>
              <textarea
                value={noteText}
                onChange={(e) => handleSaveNote(e.target.value)}
                placeholder="Write key takeaways or timestamps for this lecture..."
                className="w-full h-24 resize-none rounded-xl border border-gray-200 bg-gray-50/70 p-3 text-sm text-gray-700 placeholder-gray-400 outline-none focus:border-blue-400 focus:bg-white transition-all"
              />
            </div>
          )}
        </div>

        {/* Right - Curriculum */}
        <div className={`${theaterMode ? 'w-full' : 'lg:w-96'} space-y-6`}>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden sticky top-32">
            <div className="p-6 border-b border-gray-50 bg-gray-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-gray-900">Course Curriculum</h2>
                  <p className="text-sm text-gray-500 font-medium">{course?.lectures?.length || 0} lessons</p>
                </div>
                {course?.lectures?.length > 0 && (
                  <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                    {Math.round((completedIds.length / course.lectures.length) * 100)}%
                  </span>
                )}
              </div>
              {course?.lectures?.length > 0 && (
                <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((completedIds.length / course.lectures.length) * 100))}%` }}
                  />
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  onClick={handleOpenQuiz}
                  className="flex-1 py-2 px-3 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <FaClipboardCheck size={13} />
                  Take Quiz
                </button>
                <button
                  onClick={() => setShowCertificate(true)}
                  disabled={!quizPassed && !(course?.lectures?.length > 0 && completedIds.length >= course.lectures.length)}
                  title="Complete all lectures or pass the quiz (60%+) to unlock"
                  className="flex-1 py-2 px-3 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <FaAward size={13} />
                  Certificate
                </button>
              </div>
            </div>
            
            <div className="max-h-[60vh] overflow-y-auto">
              {course?.lectures?.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-sm font-medium">
                  No lectures available yet.
                </div>
              ) : (
                course?.lectures?.map((lecture, index) => (
                  <button
                    key={lecture._id || index}
                    onClick={() => setSelectedLecture(lecture)}
                    className={`w-full flex items-center justify-between p-5 border-b border-gray-50 last:border-0 transition-colors text-left group ${
                      selectedLecture?._id === lecture._id
                        ? 'bg-blue-50/50'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        selectedLecture?._id === lecture._id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-400 group-hover:bg-gray-200'
                      }`}>
                        <span className="text-xs font-bold">{index + 1}</span>
                      </div>
                      <div>
                        <h4 className={`text-sm font-bold ${
                          selectedLecture?._id === lecture._id ? 'text-blue-600' : 'text-gray-700'
                        }`}>
                          {lecture.lectureTitle}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <FaPlayCircle size={10} className="text-gray-400" />
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Video</span>
                          {lecture.notesUrl && (
                            <span className="text-[10px] text-blue-600 font-bold uppercase tracking-widest">• Notes</span>
                          )}
                        </div>
                      </div>
                    </div>
                    {(completedIds.includes(lecture._id) || userData?.completedLectures?.includes(lecture._id)) && (
                      <FaCheckCircle className="text-green-500" size={16} />
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Quiz Modal */}
      {showQuiz && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Course Assessment Quiz</h3>
                <p className="text-xs text-gray-500 mt-0.5">{course?.title} • Score 60%+ to unlock certificate</p>
              </div>
              <button onClick={() => setShowQuiz(false)} className="text-gray-400 hover:text-gray-700 font-bold text-lg cursor-pointer">✕</button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {quizLoading ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mx-auto" />
                  <p className="text-sm text-gray-500 font-medium">Generating questions for this course...</p>
                </div>
              ) : (
                quizQuestions.map((q, qIdx) => (
                  <div key={qIdx} className="space-y-3 p-4 rounded-2xl bg-gray-50 border border-gray-100">
                    <p className="font-bold text-sm text-gray-900">{qIdx + 1}. {q.question}</p>
                    <div className="grid grid-cols-1 gap-2">
                      {q.options?.map((opt, oIdx) => {
                        const isSelected = selectedAnswers[qIdx] === oIdx;
                        const isCorrect = q.correctIndex === oIdx;
                        let style = "bg-white border-gray-200 text-gray-700 hover:border-indigo-300";
                        if (quizSubmitted) {
                          if (isCorrect) style = "bg-green-50 border-green-400 text-green-800 font-semibold";
                          else if (isSelected) style = "bg-red-50 border-red-400 text-red-700";
                        } else if (isSelected) {
                          style = "bg-indigo-50 border-indigo-500 text-indigo-800 font-semibold";
                        }
                        return (
                          <button
                            key={oIdx}
                            disabled={quizSubmitted}
                            onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            className={`text-left px-4 py-2.5 rounded-xl border text-xs transition-all cursor-pointer ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && q.explanation && (
                      <p className="text-xs text-gray-600 bg-white p-2.5 rounded-lg border border-gray-100">{q.explanation}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-5 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50">
              {quizSubmitted ? (
                <>
                  <button
                    onClick={() => { setQuizSubmitted(false); setSelectedAnswers({}); }}
                    className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-white cursor-pointer"
                  >
                    Retake Quiz
                  </button>
                  {quizPassed && (
                    <button
                      onClick={() => { setShowQuiz(false); setShowCertificate(true); }}
                      className="px-5 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600 cursor-pointer"
                    >
                      View Certificate 🏆
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={handleSubmitQuiz}
                  disabled={quizLoading || Object.keys(selectedAnswers).length < quizQuestions.length}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  Submit Answers
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Certificate Modal */}
      {showCertificate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-8 shadow-2xl space-y-6 text-center border-8 border-double border-amber-200 relative">
            <button onClick={() => setShowCertificate(false)} className="absolute top-4 right-5 text-gray-400 hover:text-gray-700 font-bold text-lg print:hidden cursor-pointer">✕</button>
            <div className="text-amber-500 flex justify-center"><FaAward size={44} /></div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-600">EliteCourses • Certificate of Completion</p>
            <h2 className="text-3xl font-black text-gray-900">{userData?.name || 'Student'}</h2>
            <p className="text-sm text-gray-600 max-w-md mx-auto">
              has successfully completed the course requirements and assessment for
            </p>
            <h3 className="text-xl font-bold text-indigo-700">{course?.title}</h3>
            <div className="flex justify-between items-center pt-6 border-t border-gray-100 text-xs text-gray-400">
              <span>Date: {new Date().toLocaleDateString('en-IN')}</span>
              <span>ID: EC-{courseId?.slice(-6).toUpperCase()}</span>
            </div>
            <div className="pt-2 print:hidden">
              <button
                onClick={() => window.print()}
                className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
              >
                Print / Save as PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher Lecture Notes Viewer Modal */}
      {showNotesModal && lectureNotesViewUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
          <div className="bg-white rounded-3xl w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden border border-gray-100">
            <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3 bg-gray-50">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-gray-900 truncate">
                  {selectedLecture?.notesName || 'Lecture Notes'}
                </h3>
                <p className="text-xs text-gray-500 truncate">{selectedLecture?.lectureTitle}</p>
              </div>
              <div className="flex items-center gap-2.5">
                <a
                  href={lectureNotesViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold transition"
                >
                  Open in Tab ↗
                </a>
                <a
                  href={lectureNotesDownloadUrl}
                  download={selectedLecture?.notesName || 'lecture-notes.pdf'}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
                >
                  📄 Download
                </a>
                <button
                  type="button"
                  onClick={() => setShowNotesModal(false)}
                  className="w-8 h-8 rounded-xl bg-gray-200/70 hover:bg-gray-200 text-gray-700 font-bold text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="flex-1 bg-gray-100 overflow-hidden">
              {isPdfNotes ? (
                notesLoading ? (
                  <div className="h-full flex flex-col items-center justify-center gap-3 text-gray-500">
                    <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
                    <p className="text-sm font-medium">Loading PDF notes...</p>
                  </div>
                ) : notesError ? (
                  <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <p className="text-sm font-semibold text-red-600">{notesError}</p>
                    <a
                      href={lectureNotesDownloadUrl}
                      download={selectedLecture?.notesName || 'lecture-notes.pdf'}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
                    >
                      📄 Download PDF Instead
                    </a>
                  </div>
                ) : notesBlobUrl ? (
                  <iframe
                    src={notesBlobUrl}
                    title={selectedLecture?.notesName || 'Lecture Notes'}
                    className="w-full h-full border-0"
                  />
                ) : null
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <p className="text-sm font-semibold text-gray-700">
                    Preview is available for PDF files. Click below to download and open this document:
                  </p>
                  <a
                    href={lectureNotesDownloadUrl}
                    download={selectedLecture?.notesName || 'lecture-notes'}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
                  >
                    📄 Download {selectedLecture?.notesName || 'Notes'}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ViewLecture;
