import nodemailer from "nodemailer"
import dotenv from "dotenv"
dotenv.config()
const transporter = nodemailer.createTransport({
  service: "Gmail",
  port: 465,
  secure: true, 
  auth: {
    user: process.env.EMAIL,
    pass: process.env.EMAIL_PASS,
  },
});


const sendMail = async (to, otp) => {
  return await transporter.sendMail({
    from: `"EliteCourses" <${process.env.EMAIL}>`,
    to: to,
    subject: "Reset Your Password - EliteCourses",
    html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="color:#2563eb;margin-top:0;">Password Reset OTP</h2>
      <p>Your OTP for resetting your EliteCourses password is:</p>
      <div style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#111827;padding:12px 0;">${otp}</div>
      <p style="color:#6b7280;font-size:13px;">This OTP expires in 5 minutes. If you did not request this, please ignore this email.</p>
    </div>`,
  });
};


export default sendMail