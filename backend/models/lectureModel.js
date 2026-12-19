import mongoose from "mongoose";

const lectureSchema = new mongoose.Schema({
    lectureTitle:{
        type:String,
        required:true
    },
    videoUrl:{
        type:String
    },
    notesUrl:{
        type:String,
        default:""
    },
    notesName:{
        type:String,
        default:""
    },
    description:{
        type:String,
        default:""
    },
    isPreviewFree:{
        type:Boolean
    },
    
},{timestamps:true})


const Lecture = mongoose.model("Lecture" , lectureSchema)

export default Lecture