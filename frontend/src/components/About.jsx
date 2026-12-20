import React from 'react'
import about from "../assets/about.jpg"
import { BiSolidBadgeCheck } from "react-icons/bi";

function About() {
  return (
    <div className="flex flex-col lg:flex-row items-center gap-12 max-w-7xl mx-auto px-6 md:px-12">
      <div className="lg:w-1/2 relative">
        <img 
          src={about} 
          className="w-full h-auto rounded-2xl shadow-xl object-cover" 
          alt="About our platform" 
        />
      </div>
      
      <div className="lg:w-1/2 space-y-8">
        <div className="space-y-4">
          <h3 className="text-blue-600 font-bold uppercase tracking-wider text-sm">Why EliteCourses</h3>
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 leading-tight">
            Built for live interactive learning, smart revision & real career outcomes
          </h2>
          <p className="text-gray-600 text-lg leading-relaxed">
            Attend HD live classes with real-time chat & raise-hand, watch protected recorded lectures with split-screen PDF notes and timestamp bookmarks, and solve doubts 24/7 with our AI Tutor.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {[
            "Live Interactive Classes & Auto-Recordings",
            "Per-Lecture PDF Notes & Split Reader",
            "24/7 AI Doubt Tutor & Voice Search",
            "Protected Video Player & Certificates"
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3 text-gray-700 font-medium">
              <BiSolidBadgeCheck className="text-blue-600 shrink-0" size={24} />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default About;
