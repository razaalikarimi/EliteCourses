import OpenAI from "openai";
import dotenv from "dotenv";
import Course from "../models/courseModel.js";
dotenv.config();


const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findCoursesByTerm = async (term) => {
  const safe = escapeRegex(term.trim());
  if (!safe) return [];
  return Course.find({
    isPublished: true,
    $or: [
      { title: { $regex: safe, $options: "i" } },
      { subTitle: { $regex: safe, $options: "i" } },
      { description: { $regex: safe, $options: "i" } },
      { category: { $regex: safe, $options: "i" } },
      { level: { $regex: safe, $options: "i" } },
    ],
  });
};

export const searchWithAi = async (req, res) => {
  try {
    const { input } = req.body;

    if (!input || !input.trim()) {
      return res.status(400).json({ message: "Search query is required" });
    }

    const query = input.trim();
    const allPublished = await Course.find({ isPublished: true });

    if (allPublished.length === 0) {
      return res.status(200).json({
        courses: [],
        message: "There are no published courses on the platform right now.",
      });
    }

    // If OpenAI key is missing, fall back to direct regex search
    if (!process.env.OPENAI_API_KEY) {
      const direct = await findCoursesByTerm(query);
      return res.status(200).json({
        courses: direct,
        message:
          direct.length > 0
            ? `I found ${direct.length} course${direct.length > 1 ? "s" : ""} matching "${query}".`
            : `No courses found for "${query}".`,
      });
    }

    const catalogSummary = allPublished.map((c) => ({
      id: c._id.toString(),
      title: c.title,
      category: c.category,
      level: c.level,
      price: c.price,
      subTitle: c.subTitle || "",
    }));

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const prompt = `You are strictly a Course Catalog Search Assistant for EliteCourses (an LMS platform). You are NOT a general AI tutor.
Here is the complete list of published courses currently available on the platform:
${JSON.stringify(catalogSummary)}

User query: "${query}"

Respond ONLY with valid JSON (no markdown fences) in this exact format:
{
  "answer": "A concise 1-2 sentence response ONLY about which courses on EliteCourses match this query (count, course titles, categories). NEVER explain, define, or teach concepts like React, Python, etc. If they ask a conceptual question, tell them which matching course on EliteCourses covers that topic and suggest enrolling to learn with the AI Tutor.",
  "courseIds": ["id1", "id2"]
}

Rules:
- Strictly do NOT answer educational/conceptual questions or give tutorials/definitions.
- Only recommend courses from the list above, or summarize the available course categories/counts when asked about the catalog.
- If nothing matches, return "courseIds": [] and state which categories ARE available on EliteCourses.`;

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
    });

    const raw = response.choices[0]?.message?.content?.trim() || "{}";
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }

    const idSet = new Set(Array.isArray(parsed.courseIds) ? parsed.courseIds : []);
    let matchedCourses = allPublished.filter((c) => idSet.has(c._id.toString()));

    // Fallback to regex if OpenAI returned no IDs but direct text matches
    if (matchedCourses.length === 0) {
      matchedCourses = await findCoursesByTerm(query);
    }

    const answer =
      typeof parsed.answer === "string" && parsed.answer.trim()
        ? parsed.answer.trim()
        : matchedCourses.length > 0
          ? `I found ${matchedCourses.length} course${matchedCourses.length > 1 ? "s" : ""} for you.`
          : `Sorry, I couldn't find any courses matching "${query}".`;

    return res.status(200).json({ courses: matchedCourses, message: answer });
  } catch (error) {
    console.error("searchWithAi error:", error?.message || error);
    return res.status(500).json({ message: "AI search failed. Please try again." });
  }
};