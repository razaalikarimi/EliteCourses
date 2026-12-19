import { v2 as cloudinary } from "cloudinary";
import fs from "fs";

const uploadOnCloudinary = async (filePath) => {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });

  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }

  try {
    const stats = fs.statSync(filePath);
    const isLarge = stats.size > 15 * 1024 * 1024; // > 15MB

    const uploadResult = isLarge
      ? await cloudinary.uploader.upload_large(filePath, {
          resource_type: "video",
          chunk_size: 6000000,
        })
      : await cloudinary.uploader.upload(filePath, {
          resource_type: "auto",
        });

    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return uploadResult?.secure_url || null;
  } catch (error) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    console.error("Cloudinary upload error:", error?.message || error);
    return null;
  }
};

export default uploadOnCloudinary;
