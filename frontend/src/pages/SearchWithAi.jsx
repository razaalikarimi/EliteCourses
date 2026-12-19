import React, { useEffect, useRef, useState } from 'react'
import ai from "../assets/ai.png"
import ai1 from "../assets/SearchAi.png"
import { RiMicAiFill } from "react-icons/ri";
import axios from 'axios';
import { serverUrl } from '../App';
import { useNavigate } from 'react-router-dom';
import start from "../assets/start.mp3"
import { FaArrowLeftLong } from "react-icons/fa6";
import Nav from '../components/Nav';
import { toast } from 'react-toastify';

function SearchWithAi() {
  const [input, setInput] = useState('');
  const [recommendations, setRecommendations] = useState([]);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [aiMessage, setAiMessage] = useState('');
  const recognitionRef = useRef(null);
  const navigate = useNavigate();

  function buildSpokenSummary(query, courses) {
    if (!courses || courses.length === 0) {
      return `Sorry, I couldn't find any courses matching "${query}". Try searching for Web Development, AI, or Data Science.`;
    }
    if (courses.length === 1) {
      const c = courses[0];
      return `I found 1 course for your search: ${c.title}${c.category ? ` in ${c.category}` : ''}.`;
    }
    const topTitles = courses.slice(0, 2).map((c) => c.title).join(', and ');
    return `I found ${courses.length} courses for your search, including ${topTitles}.`;
  }

  function speak(message) {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    window.speechSynthesis.speak(utterance);
  }

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleRecommendation = async (query) => {
    const trimmed = query?.trim();
    if (!trimmed) return;
    setLoading(true);
    setSearched(true);
    setErrorMsg('');
    try {
      const result = await axios.post(
        `${serverUrl}/api/ai/search`,
        { input: trimmed },
        { withCredentials: true, timeout: 20000 }
      );
      const payload = result.data;
      const data = Array.isArray(payload) ? payload : Array.isArray(payload?.courses) ? payload.courses : [];
      const summary = (!Array.isArray(payload) && payload?.message) || buildSpokenSummary(trimmed, data);
      setRecommendations(data);
      setAiMessage(summary);
      speak(summary);
    } catch (error) {
      console.error("AI search error:", error);
      const msg = error.response?.data?.message || "Search failed. Please try again.";
      setErrorMsg(msg);
      setAiMessage('');
      toast.error(msg);
    } finally {
      setLoading(false);
      setListening(false);
    }
  };

  const handleSearch = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Voice search is not supported in this browser. Please type your query.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = async (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim() || '';
      setListening(false);
      if (transcript) {
        setInput(transcript);
        await handleRecommendation(transcript);
      }
    };

    recognition.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        toast.error("Microphone permission denied. Please allow mic access or type your query.");
      } else if (e.error === 'network') {
        toast.error("Voice service unavailable in this browser (Brave blocks speech API). Please type your query.");
      } else if (e.error !== 'aborted') {
        toast.error("Could not hear clearly. Please try again or type your query.");
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      setListening(true);
      setErrorMsg('');
      const startSound = new Audio(start);
      startSound.play().catch(() => {});
      recognition.start();
    } catch (err) {
      console.error("SpeechRecognition start error:", err);
      setListening(false);
      toast.error("Could not start voice search. Please type your query.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Nav />
      
      <main className="flex-1 max-w-4xl mx-auto w-full pt-32 pb-20 px-6">
        <div className="space-y-12">
          <div className="text-center space-y-4">
            <button 
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors font-medium text-sm mb-4"
            >
              <FaArrowLeftLong /> Back to home
            </button>
            <div className="flex items-center justify-center gap-4">
              <div className="p-3 bg-blue-50 rounded-2xl shadow-sm">
                <img src={ai} className="w-8 h-8" alt="AI" />
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-gray-900">
                Search with <span className="text-blue-600">AI</span>
              </h1>
            </div>
            <p className="text-gray-500 font-medium max-w-lg mx-auto">
              Our AI search helps you find exactly what you need. Just type or use your voice to search our catalog.
            </p>
          </div>

          <div className="bg-white p-2 rounded-3xl border border-gray-100 shadow-xl shadow-blue-50/50 flex items-center gap-2">
            <div className="flex-1 relative">
              <input
                type="text"
                className="w-full pl-6 pr-4 py-5 bg-transparent border-0 focus:ring-0 text-gray-900 font-medium placeholder-gray-400"
                placeholder="What do you want to learn? (e.g. AI, MERN, Cloud...)"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !loading && handleRecommendation(input)}
              />
            </div>
            <div className="flex items-center gap-2 pr-2">
              <button
                type="button"
                onClick={handleSearch}
                title={listening ? "Stop listening" : "Search by voice"}
                className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all cursor-pointer ${
                  listening ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <RiMicAiFill size={24} />
              </button>
              <button
                type="button"
                disabled={!input.trim() || loading}
                onClick={() => handleRecommendation(input)}
                className="px-8 h-14 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 disabled:opacity-50 disabled:shadow-none cursor-pointer"
              >
                {loading ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>

          {listening && (
            <div className="text-center animate-bounce">
              <p className="text-blue-600 font-bold">Listening... (Click mic to stop)</p>
            </div>
          )}

          {/* Suggested Prompt Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-semibold text-gray-400 mr-1">Try asking:</span>
            {[
              "What courses do you offer?",
              "Web Development",
              "AI & Machine Learning",
              "App Development",
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => {
                  setInput(chip);
                  handleRecommendation(chip);
                }}
                className="px-3.5 py-1.5 rounded-full bg-white border border-gray-200 text-xs font-semibold text-gray-600 hover:border-blue-300 hover:text-blue-600 hover:bg-blue-50/50 transition-all shadow-xs cursor-pointer disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
              {[1, 2].map((n) => (
                <div key={n} className="p-6 bg-white rounded-2xl border border-gray-100 shadow-sm space-y-3 animate-pulse">
                  <div className="h-3 w-24 bg-blue-100 rounded" />
                  <div className="h-5 w-3/4 bg-gray-200 rounded" />
                  <div className="h-4 w-full bg-gray-100 rounded" />
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="text-center">
              <p className="text-red-600 font-medium text-sm">{errorMsg}</p>
            </div>
          )}

          {!loading && searched && !errorMsg && recommendations.length === 0 && (
            <div className="text-center py-8 px-6 bg-white rounded-2xl border border-gray-100 shadow-sm space-y-2">
              <p className="text-gray-800 font-semibold">
                {aiMessage || `No courses found for "${input}"`}
              </p>
              {!aiMessage && (
                <p className="text-gray-400 text-sm">Try another topic like Web Development, AI/ML, or Data Science.</p>
              )}
            </div>
          )}

          {recommendations.length > 0 && (
            <div className="space-y-8 pt-8">
              <div className="flex items-center gap-3">
                <img src={ai1} className="w-10 h-10 rounded-full" alt="AI" />
                <div>
                  <h2 className="text-xl font-bold text-gray-900">AI Recommendations</h2>
                  {aiMessage && (
                    <p className="text-sm text-gray-500 mt-0.5">{aiMessage}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {recommendations.map((course, index) => (
                  <div
                    key={index}
                    className="p-6 bg-white rounded-2xl border border-gray-100 shadow-sm hover:border-blue-200 hover:shadow-xl hover:shadow-blue-50 transition-all cursor-pointer group"
                    onClick={() => navigate(`/viewcourse/${course._id}`)}
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">{course.category}</span>
                      <h3 className="text-lg font-bold text-gray-900 group-hover:text-blue-600 transition-colors">
                        {course.title}
                      </h3>
                      <p className="text-sm text-gray-500 font-medium line-clamp-2">
                        {course.subTitle || "A comprehensive course designed by experts to help you master this field."}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default SearchWithAi;
