import express from "express";
import {
  customerRegister,
  sellerRegister,
  login,
  getMe,
  logout,
  verifyRegistrationOtp,
  resendRegistrationOtp,
  sendContactOtp,
  verifyContactOtp,
  registerWithProofs,
  listSellers,
  reviewSeller,
} from "../controllers/userController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";
import rateLimit from "express-rate-limit";

const router = express.Router();

const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  });

// Each limiter keeps its own counter.
// Sending codes costs money (SMS), so it is the strictest.
const sendLimiter = limiter(10);
const verifyLimiter = limiter(30);
const registerLimiter = limiter(10);
const loginLimiter = limiter(20);

// New sign-up flow: verify mobile + email, then set a password
router.post("/otp/send", sendLimiter, sendContactOtp);
router.post("/otp/verify", verifyLimiter, verifyContactOtp);
router.post("/register", registerLimiter, registerWithProofs);

// Resend works for any pending code (same endpoint as before)
router.post("/resend-otp", sendLimiter, resendRegistrationOtp);

// Older single-channel sign-up (kept so nothing else breaks)
router.post("/customer/register", sendLimiter, customerRegister);
router.post("/seller/register", sendLimiter, sellerRegister);
router.post("/verify-otp", verifyLimiter, verifyRegistrationOtp);

router.post("/login", loginLimiter, login);
router.get("/me", protect, getMe);
router.post("/logout", logout);

// Admin only: approve or reject seller applications
router.get("/admin/sellers", protect, authorize("admin"), listSellers);
router.patch("/admin/sellers/:id", protect, authorize("admin"), reviewSeller);

export default router;
