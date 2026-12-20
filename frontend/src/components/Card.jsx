import React, { useState } from "react";
import { FaStar, FaEye, FaCheckCircle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";

const CourseCard = ({ thumbnail, title, category, price, id, reviews }) => {
  const navigate = useNavigate();
  const [showPreview, setShowPreview] = useState(false);
  
  const calculateAverageRating = (reviews) => {
    if (!reviews || reviews.length === 0) return 0;
    const total = reviews.reduce((sum, review) => sum + review.rating, 0);
    return (total / reviews.length).toFixed(1);
  };

  const avgRating = calculateAverageRating(reviews);
  const numericPrice = Number(price) || 0;
  const originalPrice = numericPrice > 0 ? Math.round(numericPrice / 0.7) : 0;

  return (
    <div 
      className="group bg-white rounded-xl overflow-hidden border border-gray-100 hover:border-blue-100 hover:shadow-xl hover:shadow-blue-50/50 transition-all duration-300 cursor-pointer flex flex-col h-full"
      onClick={() => navigate(`/viewcourse/${id}`)}
    >
      <div className="aspect-video overflow-hidden bg-gray-100 relative">
        <img
          src={thumbnail}
          alt={title}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 bg-white/90 backdrop-blur text-xs font-bold text-gray-900 rounded-lg shadow-sm uppercase tracking-wider">
            {category}
          </span>
          {numericPrice > 0 && (
            <span className="px-2.5 py-1 bg-emerald-500 text-white text-[10px] font-extrabold rounded-lg shadow-sm uppercase tracking-wider">
              30% OFF
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowPreview(true);
          }}
          className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900/85 hover:bg-gray-900 text-white text-[11px] font-bold backdrop-blur shadow-md cursor-pointer"
        >
          <FaEye size={11} /> Quick Preview
        </button>
      </div>

      <div className="p-5 flex flex-col flex-grow">
        <h3 className="text-lg font-bold text-gray-900 line-clamp-2 leading-snug mb-4 group-hover:text-blue-600 transition-colors">
          {title}
        </h3>
        
        <div className="mt-auto flex items-center justify-between pt-4 border-t border-gray-50">
          <div className="flex items-center gap-1.5">
            <FaStar className="text-yellow-400" size={14} />
            <span className="text-sm font-bold text-gray-700">{avgRating}</span>
            <span className="text-xs text-gray-400 font-medium">({reviews?.length || 0})</span>
          </div>
          <div className="flex items-baseline gap-2">
            {numericPrice > 0 ? (
              <>
                <span className="text-xs text-gray-400 line-through font-medium">
                  ₹{originalPrice.toLocaleString()}
                </span>
                <span className="text-xl font-black text-gray-900">
                  ₹{numericPrice.toLocaleString()}
                </span>
              </>
            ) : (
              <span className="text-xl font-black text-emerald-500">Free</span>
            )}
          </div>
        </div>
      </div>

      {/* Quick Preview Modal */}
      {showPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setShowPreview(false);
          }}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aspect-video bg-gray-100 relative">
              <img src={thumbnail} alt={title} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white text-sm font-bold hover:bg-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg uppercase tracking-wider">
                  {category}
                </span>
                <div className="flex items-center gap-1.5 text-sm font-bold text-gray-700">
                  <FaStar className="text-yellow-400" size={14} />
                  <span>{avgRating}</span>
                  <span className="text-xs text-gray-400 font-medium">({reviews?.length || 0} reviews)</span>
                </div>
              </div>

              <h3 className="text-xl font-bold text-gray-900 leading-snug">{title}</h3>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold text-gray-600 pt-1">
                <div className="flex items-center gap-2">
                  <FaCheckCircle className="text-emerald-500 shrink-0" /> HD Recorded + Live Classes
                </div>
                <div className="flex items-center gap-2">
                  <FaCheckCircle className="text-emerald-500 shrink-0" /> Downloadable PDF Notes
                </div>
                <div className="flex items-center gap-2">
                  <FaCheckCircle className="text-emerald-500 shrink-0" /> 24/7 AI Doubt Tutor
                </div>
                <div className="flex items-center gap-2">
                  <FaCheckCircle className="text-emerald-500 shrink-0" /> Verified Certificate
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2">
                  {numericPrice > 0 ? (
                    <>
                      <span className="text-sm text-gray-400 line-through">₹{originalPrice.toLocaleString()}</span>
                      <span className="text-2xl font-black text-gray-900">₹{numericPrice.toLocaleString()}</span>
                    </>
                  ) : (
                    <span className="text-2xl font-black text-emerald-500">Free</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPreview(false);
                    navigate(`/viewcourse/${id}`);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                >
                  View Full Course →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CourseCard;
