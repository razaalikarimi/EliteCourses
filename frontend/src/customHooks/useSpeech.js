import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

/**
 * Reusable hook for browser SpeechRecognition (voice-to-text)
 * and SpeechSynthesis (text-to-speech).
 */
export const useSpeech = () => {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  };

  const toggleListening = (onTranscript) => {
    if (listening) {
      stopListening();
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Voice input is not supported in this browser. Please type your question.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim() || "";
      setListening(false);
      if (transcript && typeof onTranscript === "function") {
        onTranscript(transcript);
      }
    };

    recognition.onerror = (e) => {
      setListening(false);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        toast.error("Microphone permission denied. Please allow mic access.");
      } else if (e.error === "network") {
        toast.error("Voice service unavailable in this browser (Brave blocks speech API).");
      } else if (e.error !== "aborted") {
        toast.error("Could not hear clearly. Please try again.");
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    try {
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      toast.error("Could not start voice input.");
    }
  };

  const stopSpeaking = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const speak = (rawText) => {
    if (!("speechSynthesis" in window) || !rawText) return;
    window.speechSynthesis.cancel();
    const cleanText = rawText
      .replace(/(?:Source:\s*|Link:\s*)?https?:\/\/[^\s]+/gi, "")
      .replace(/\*\*/g, "")
      .trim();
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  return {
    listening,
    speaking,
    toggleListening,
    stopListening,
    speak,
    stopSpeaking,
  };
};
