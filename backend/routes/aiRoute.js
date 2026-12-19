import express from "express"
import { searchWithAi, generateCourseQuiz } from "../controllers/aiController.js"

let aiRouter = express.Router()

aiRouter.post("/search", searchWithAi)
aiRouter.post("/quiz", generateCourseQuiz)

export default aiRouter