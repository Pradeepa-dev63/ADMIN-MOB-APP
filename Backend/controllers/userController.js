import userModel from "../models/User.js";
import OtpChallenge from "../models/otpChallengeModel.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { sendOtp } from "../services/otpDelivery.js";

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_RESENDS = 5;

// Create JWT token
const generateToken = (userId) => {
  if (!process.env.JWT_SECRET) {





    
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

// Cookie settings
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: "/",
};

// Safe user response; never include the password or OTP
const userResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  sellerStatus: user.sellerStatus,
  shopName: user.shopName,
  shopAddress: user.shopAddress,
  isVerified: user.isVerified,
  verifiedVia: user.verifiedVia,
});

const makeOtp = () =>
  String(randomInt(0, 1_000_000)).padStart(6, "0");

const hashOtp = (challengeId, code) => {
  if (!process.env.OTP_HMAC_SECRET) {
    throw new Error("OTP_HMAC_SECRET is not configured");
  }

  return createHmac("sha256", process.env.OTP_HMAC_SECRET)
    .update(`${challengeId}:${code}`)
    .digest("hex");
};

const compareHashes = (first, second) => {
  if (
    typeof first !== "string" ||
    typeof second !== "string" ||
    !/^[a-f0-9]{64}$/i.test(first) ||
    !/^[a-f0-9]{64}$/i.test(second)
  ) {
    return false;
  }

  const firstBuffer = Buffer.from(first, "hex");
  const secondBuffer = Buffer.from(second, "hex");

  return (
    firstBuffer.length === secondBuffer.length &&
    timingSafeEqual(firstBuffer, secondBuffer)
  );
};

const normalizePhone = (value) => {
  if (typeof value !== "string") return null;

  const phone = value.trim().replace(/[\s()-]/g, "");

  if (/^[6-9]\d{9}$/.test(phone)) {
    return `+91${phone}`;
  }

  if (/^\+91[6-9]\d{9}$/.test(phone)) {
    return phone;
  }

  return null;
};

const maskDestination = (channel, destination) => {
  if (channel === "phone") {
    return `${destination.slice(0, 3)}******${destination.slice(-3)}`;
  }

  const [localPart, domain] = destination.split("@");

  if (!localPart || !domain) return "your email";

  return `${localPart[0]}***@${domain}`;
};

// Save the pending sign-up + a hashed code, then send the code.
// NO user is created here. The user is created only after the code is verified.
const createChallenge = async ({ channel, destination, signup }) => {
  const code = makeOtp();
  const now = new Date();

  const challenge = new OtpChallenge({
    channel,
    destination,
    signup,
    codeHash: "pending",
    attempts: 0,
    resendCount: 0,
    lastSentAt: now,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS),
  });

  challenge.codeHash = hashOtp(challenge._id.toString(), code);
  await challenge.save();

  // DEV ONLY: print the code in the server terminal (set OTP_DEV_LOG=true in .env).
  // Turn this off before going live.
  if (process.env.OTP_DEV_LOG === "true") {
    console.log(`[DEV ONLY] OTP for ${destination}: ${code}`);
  }

  try {
    await sendOtp(channel, destination, code);
  } catch (error) {
    // Do not log the OTP or provider message body.
    console.error("OTP delivery failed:", error.message);

    return {
      sent: false,
      verificationId: challenge._id,
    };
  }

  return {
    sent: true,
    verificationId: challenge._id,
  };
};

// Step 1 of sign-up: validate, then send ONE code to the chosen channel
const registerUser = async (req, res, role) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      verifyVia = "email",
    } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    const cleanName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 60) {
      return res.status(400).json({
        success: false,
        message: "Name must be between 2 and 60 characters",
      });
    }

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 8 and 128 characters",
      });
    }

    if (!["email", "phone"].includes(verifyVia)) {
      return res.status(400).json({
        success: false,
        message: "Choose email or mobile verification",
      });
    }

    let normalizedPhone = null;

    if (phone) {
      normalizedPhone = normalizePhone(phone);

      if (!normalizedPhone) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid 10-digit Indian mobile number",
        });
      }
    }

    if (verifyVia === "phone" && !normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "A valid mobile number is required for mobile verification",
      });
    }

    const existingEmail = await userModel.findOne({
      email: normalizedEmail,
    });

    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered",
      });
    }

    if (normalizedPhone) {
      const existingPhone = await userModel.findOne({
        phone: normalizedPhone,
      });

      if (existingPhone) {
        return res.status(409).json({
          success: false,
          message: "Phone number is already registered",
        });
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const channel = verifyVia;
    const destination =
      channel === "email" ? normalizedEmail : normalizedPhone;

    const result = await createChallenge({
      channel,
      destination,
      signup: {
        name: cleanName,
        email: normalizedEmail,
        phone: normalizedPhone || "",
        passwordHash,
        role,
      },
    });

    const masked = maskDestination(channel, destination);

    if (!result.sent) {
      return res.status(503).json({
        success: false,
        message:
          "The verification code could not be sent. Try resending it.",
        verificationId: result.verificationId,
        channel,
        destination: masked,
      });
    }

    return res.status(202).json({
      success: true,
      message: "Verification code sent",
      verificationRequired: true,
      verificationId: result.verificationId,
      channel,
      destination: masked,
    });
  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

// CUSTOMER SIGN UP
export const customerRegister = async (req, res) => {
  return registerUser(req, res, "customer");
};

// SELLER SIGN UP
export const sellerRegister = async (req, res) => {
  return registerUser(req, res, "seller");
};

// Step 2 of sign-up: check the code, THEN save the user in the database
export const verifyRegistrationOtp = async (req, res) => {
  try {
    const { verificationId, code } = req.body || {};

    if (
      typeof verificationId !== "string" ||
      !mongoose.isValidObjectId(verificationId) ||
      typeof code !== "string" ||
      !/^\d{6}$/.test(code)
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid verification ID and six-digit code",
      });
    }

    const challenge = await OtpChallenge.findById(verificationId);

    if (!challenge || challenge.consumedAt) {
      return res.status(400).json({
        success: false,
        message: "Code is invalid or already used. Request a new code.",
      });
    }

    const now = new Date();

    if (challenge.expiresAt <= now) {
      await OtpChallenge.deleteOne({ _id: challenge._id });

      return res.status(400).json({
        success: false,
        message: "Code has expired. Please sign up again.",
      });
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Request a new code.",
      });
    }

    const submittedHash = hashOtp(challenge._id.toString(), code);

    if (!compareHashes(submittedHash, challenge.codeHash)) {
      await OtpChallenge.updateOne(
        {
          _id: challenge._id,
          consumedAt: null,
          attempts: { $lt: MAX_OTP_ATTEMPTS },
        },
        { $inc: { attempts: 1 } }
      );

      return res.status(400).json({
        success: false,
        message: "Incorrect verification code",
      });
    }

    // Keep the pending sign-up details, then atomically mark the code as used
    // and remove the stored password hash from the challenge.
    const signup = challenge.signup;

    const consumedChallenge = await OtpChallenge.findOneAndUpdate(
      {
        _id: challenge._id,
        codeHash: submittedHash,
        consumedAt: null,
        expiresAt: { $gt: now },
        attempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      {
        $set: { consumedAt: now },
        $unset: { signup: "" },
      },
      { returnDocument: "after" }
    );

    if (!consumedChallenge) {
      return res.status(400).json({
        success: false,
        message: "Code is invalid, expired, or already used",
      });
    }

    if (!signup?.email || !signup?.passwordHash || !signup?.name) {
      return res.status(400).json({
        success: false,
        message: "Sign-up details were not found. Please sign up again.",
      });
    }

    // Someone may have registered the same email/phone while this code was pending
    const duplicate = await userModel.findOne({
      $or: [
        { email: signup.email },
        ...(signup.phone ? [{ phone: signup.phone }] : []),
      ],
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already registered",
      });
    }

    // THE CODE IS CORRECT: save the user in the database now
    const user = await userModel.create({
      name: signup.name,
      email: signup.email,
      ...(signup.phone ? { phone: signup.phone } : {}),
      password: signup.passwordHash,
      role: signup.role || "customer",
      isVerified: true,
      emailVerified: challenge.channel === "email",
      phoneVerified: challenge.channel === "phone",
      verifiedVia: challenge.channel,
      sellerStatus:
        signup.role === "seller" ? "pending" : "not_applicable",
    });

    // Sellers must be approved by an admin before they can sign in
    if (user.role === "seller" && user.sellerStatus !== "approved") {
      return res.status(200).json({
        success: true,
        message:
          "Account verified. Your seller account is waiting for admin approval.",
        pendingApproval: true,
      });
    }

    const token = generateToken(user._id);
    res.cookie("nearshop_token", token, cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Account verified successfully",
      user: userResponse(user),
    });
  } catch (error) {
    console.error("OTP verification error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already registered",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not verify the code",
    });
  }
};

// Resend the code for a pending sign-up
export const resendRegistrationOtp = async (req, res) => {
  try {
    const { verificationId } = req.body || {};

    if (
      typeof verificationId !== "string" ||
      !mongoose.isValidObjectId(verificationId)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid verification ID is required",
      });
    }

    const challenge = await OtpChallenge.findById(verificationId);

    if (!challenge || challenge.consumedAt) {
      return res.status(400).json({
        success: false,
        message: "Verification request not found. Please sign up again.",
      });
    }

    const now = new Date();

    if (challenge.expiresAt <= now) {
      return res.status(400).json({
        success: false,
        message: "Verification request expired. Please sign up again.",
      });
    }

    if (challenge.resendCount >= MAX_RESENDS) {
      return res.status(429).json({
        success: false,
        message: "Resend limit reached. Try again later.",
      });
    }

    if (now.getTime() - challenge.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
      return res.status(429).json({
        success: false,
        message: "Wait before requesting another code",
      });
    }

    const code = makeOtp();

    challenge.codeHash = hashOtp(challenge._id.toString(), code);
    challenge.attempts = 0;
    challenge.resendCount += 1;
    challenge.lastSentAt = now;
    challenge.expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    await challenge.save();

    // DEV ONLY: print the code in the server terminal (set OTP_DEV_LOG=true in .env)
    if (process.env.OTP_DEV_LOG === "true") {
      console.log(`[DEV ONLY] OTP for ${challenge.destination}: ${code}`);
    }

    try {
      await sendOtp(
        challenge.channel,
        challenge.destination,
        code
      );
    } catch (deliveryError) {
      console.error("OTP resend delivery failed:", deliveryError.message);

      return res.status(503).json({
        success: false,
        message: "Could not send a new verification code",
      });
    }

    return res.status(200).json({
      success: true,
      message: "A new verification code was sent",
    });
  } catch (error) {
    console.error("OTP resend error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not resend the verification code",
    });
  }
};

// ---------------------------------------------------------------------------
// NEW SIGN-UP FLOW: verify the mobile number and the email separately,
// then set a password. The user is saved ONLY in the last step.
//
//   1. POST /otp/send     { channel, destination }       -> verificationId
//   2. POST /otp/verify   { verificationId, code }       -> proof (30 min)
//   3. POST /register     { name, phone, email, password,
//                           phoneProof, emailProof }     -> user created
// ---------------------------------------------------------------------------

const PROOF_TTL = "30m";

// Seller approval switch (backend .env):
//   SELLER_APPROVAL_REQUIRED=true   -> admin must approve every new seller
//   (anything else / missing)       -> sellers are approved at sign-up and log in at once
const sellerNeedsApproval = () =>
  process.env.SELLER_APPROVAL_REQUIRED === "true";

// A short-lived signed "this contact was verified" token.
// Signed with OTP_HMAC_SECRET (a different secret from the login token).
const issueProof = (channel, destination) =>
  jwt.sign(
    { typ: "contact-proof", channel, destination },
    process.env.OTP_HMAC_SECRET,
    { algorithm: "HS256", expiresIn: PROOF_TTL }
  );

const proofIsValid = (token, channel, destination) => {
  if (typeof token !== "string" || !destination) return false;

  try {
    const claims = jwt.verify(token, process.env.OTP_HMAC_SECRET, {
      algorithms: ["HS256"],
    });

    return (
      claims.typ === "contact-proof" &&
      claims.channel === channel &&
      claims.destination === destination
    );
  } catch {
    return false;
  }
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Read and validate { channel, destination } from a request body
const readContact = (body) => {
  const { channel, destination } = body || {};

  if (channel === "phone") {
    const phone = normalizePhone(destination);
    return phone ? { channel, destination: phone } : null;
  }

  if (channel === "email" && typeof destination === "string") {
    const email = destination.trim().toLowerCase();

    return email.length <= 254 && EMAIL_PATTERN.test(email)
      ? { channel, destination: email }
      : null;
  }

  return null;
};

// Step 1: send a code to ONE contact (mobile or email)
export const sendContactOtp = async (req, res) => {
  try {
    const contact = readContact(req.body);

    if (!contact) {
      return res.status(400).json({
        success: false,
        message:
          req.body?.channel === "phone"
            ? "Enter a valid 10-digit Indian mobile number"
            : "Enter a valid email address",
      });
    }

    const existing = await userModel.findOne(
      contact.channel === "email"
        ? { email: contact.destination }
        : { phone: contact.destination }
    );

    if (existing) {
      return res.status(409).json({
        success: false,
        message:
          contact.channel === "email"
            ? "Email is already registered"
            : "Mobile number is already registered",
      });
    }

    const result = await createChallenge(contact);
    const masked = maskDestination(contact.channel, contact.destination);

    if (!result.sent) {
      return res.status(503).json({
        success: false,
        message: "The code could not be sent. Try resending it.",
        verificationId: result.verificationId,
        destination: masked,
      });
    }

    return res.status(202).json({
      success: true,
      message: "Verification code sent",
      verificationId: result.verificationId,
      destination: masked,
    });
  } catch (error) {
    console.error("Send contact OTP error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not send the verification code",
    });
  }
};

// Step 2: check the code. On success return a signed proof; nothing is saved.
export const verifyContactOtp = async (req, res) => {
  try {
    const { verificationId, code } = req.body || {};

    if (
      typeof verificationId !== "string" ||
      !mongoose.isValidObjectId(verificationId) ||
      typeof code !== "string" ||
      !/^\d{6}$/.test(code)
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter the six-digit code",
      });
    }

    const challenge = await OtpChallenge.findById(verificationId);

    if (!challenge || challenge.consumedAt) {
      return res.status(400).json({
        success: false,
        message: "Code is invalid or already used. Request a new code.",
      });
    }

    const now = new Date();

    if (challenge.expiresAt <= now) {
      await OtpChallenge.deleteOne({ _id: challenge._id });

      return res.status(400).json({
        success: false,
        message: "Code has expired. Request a new code.",
      });
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Request a new code.",
      });
    }

    const submittedHash = hashOtp(challenge._id.toString(), code);

    if (!compareHashes(submittedHash, challenge.codeHash)) {
      await OtpChallenge.updateOne(
        {
          _id: challenge._id,
          consumedAt: null,
          attempts: { $lt: MAX_OTP_ATTEMPTS },
        },
        { $inc: { attempts: 1 } }
      );

      return res.status(400).json({
        success: false,
        message: "Incorrect verification code",
      });
    }

    // Atomically mark the code as used so it cannot be reused
    const consumed = await OtpChallenge.findOneAndUpdate(
      {
        _id: challenge._id,
        codeHash: submittedHash,
        consumedAt: null,
        expiresAt: { $gt: now },
        attempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      { $set: { consumedAt: now } },
      { returnDocument: "after" }
    );

    if (!consumed) {
      return res.status(400).json({
        success: false,
        message: "Code is invalid, expired, or already used",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Verified",
      channel: challenge.channel,
      proof: issueProof(challenge.channel, challenge.destination),
    });
  } catch (error) {
    console.error("Verify contact OTP error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not verify the code",
    });
  }
};

// Step 3: both contacts verified + password set -> create the user
export const registerWithProofs = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      emailProof,
      phoneProof,
      role = "customer",
      shopName,
      shopAddress,
      gstNumber,
    } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof phone !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, mobile, email and password are required",
      });
    }

    // Admin accounts can never be created from the public sign-up
    if (!["customer", "seller"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account type",
      });
    }

    const cleanName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = normalizePhone(phone);

    if (cleanName.length < 2 || cleanName.length > 60) {
      return res.status(400).json({
        success: false,
        message: "Name must be between 2 and 60 characters",
      });
    }

    if (
      normalizedEmail.length > 254 ||
      !EMAIL_PATTERN.test(normalizedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit Indian mobile number",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 8 and 128 characters",
      });
    }

    // Sellers must give their shop details
    let cleanShopName = "";
    let cleanShopAddress = "";
    let cleanGst = "";

    if (role === "seller") {
      cleanShopName = typeof shopName === "string" ? shopName.trim() : "";
      cleanShopAddress =
        typeof shopAddress === "string" ? shopAddress.trim() : "";
      cleanGst =
        typeof gstNumber === "string" ? gstNumber.trim().toUpperCase() : "";

      if (cleanShopName.length < 2 || cleanShopName.length > 80) {
        return res.status(400).json({
          success: false,
          message: "Shop name must be between 2 and 80 characters",
        });
      }

      if (cleanShopAddress.length < 8 || cleanShopAddress.length > 250) {
        return res.status(400).json({
          success: false,
          message: "Enter the full shop address (8 to 250 characters)",
        });
      }

      // GST is optional, but if given it must look right
      if (
        cleanGst &&
        !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(cleanGst)
      ) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid 15-character GST number or leave it empty",
        });
      }
    }

    // Both contacts must have been verified in this sign-up
    if (
      !proofIsValid(phoneProof, "phone", normalizedPhone) ||
      !proofIsValid(emailProof, "email", normalizedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Verify your mobile number and email first. The verification may have expired.",
      });
    }

    const duplicate = await userModel.findOne({
      $or: [{ email: normalizedEmail }, { phone: normalizedPhone }],
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "Email or mobile number is already registered",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await userModel.create({
      name: cleanName,
      email: normalizedEmail,
      phone: normalizedPhone,
      password: passwordHash,
      role,
      isVerified: true,
      emailVerified: true,
      phoneVerified: true,
      verifiedVia: "phone",
      sellerStatus:
        role === "seller"
          ? sellerNeedsApproval()
            ? "pending"
            : "approved"
          : "not_applicable",
      ...(role === "seller"
        ? {
            shopName: cleanShopName,
            shopAddress: cleanShopAddress,
            gstNumber: cleanGst,
          }
        : {}),
    });

    // Only when approval is switched on: seller waits for the admin
    if (user.role === "seller" && user.sellerStatus !== "approved") {
      return res.status(201).json({
        success: true,
        message:
          "Account created. Your seller account is waiting for admin approval.",
        pendingApproval: true,
      });
    }

    const token = generateToken(user._id);
    res.cookie("nearshop_token", token, cookieOptions);

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      user: userResponse(user),
      ...(req.headers["x-client"] === "mobile" ? { token } : {}),
    });
  } catch (error) {
    console.error("Register error:", error.message);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email or mobile number is already registered",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Could not create the account",
    });
  }
};

// SIGN IN - CUSTOMER, SELLER OR ADMIN
// Accepts a mobile number OR an email in `identifier`
// (the older `email` / `phone` fields still work).
export const login = async (req, res) => {
  try {
    const { identifier, email, phone, password, portal } = req.body || {};

    const rawIdentifier = [identifier, phone, email].find(
      (value) => typeof value === "string" && value.trim()
    );

    if (!rawIdentifier || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Mobile number or email and password are required",
      });
    }

    let query;

    if (rawIdentifier.includes("@")) {
      query = { email: rawIdentifier.trim().toLowerCase() };
    } else {
      const normalized = normalizePhone(rawIdentifier);

      if (!normalized) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid 10-digit mobile number or an email",
        });
      }

      query = { phone: normalized };
    }

    const user = await userModel.findOne(query).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid mobile number, email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is disabled",
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid mobile number, email or password",
      });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        message: "Verify your email or phone before signing in",
        verificationRequired: true,
      });
    }

    // Seller login page only for sellers; customer login page not for sellers
    if (portal === "seller" && user.role !== "seller") {
      return res.status(403).json({
        success: false,
        message: "This is not a seller account. Use the customer login.",
      });
    }

    if (portal !== "seller" && user.role === "seller") {
      return res.status(403).json({
        success: false,
        message: "This is a seller account. Use the seller login page.",
      });
    }

    if (user.role === "seller" && user.sellerStatus !== "approved") {
      return res.status(403).json({
        success: false,
        sellerStatus: user.sellerStatus,
        message:
          user.sellerStatus === "pending"
            ? "Your seller account is waiting for admin approval."
            : "Your seller application was not approved. Please contact support.",
      });
    }

    const token = generateToken(user._id);
    res.cookie("nearshop_token", token, cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: userResponse(user),
      ...(req.headers["x-client"] === "mobile" ? { token } : {}),
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

// GET CURRENT LOGGED-IN USER
export const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: userResponse(req.user),
  });
};

// SIGN OUT
export const logout = async (req, res) => {
  res.clearCookie("nearshop_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });

  return res.status(200).json({
    success: true,
    message: "Signed out successfully",
  });
};

// ---------------------------------------------------------------------------
// ADMIN: review seller applications  (routes are protected: admin only)
// ---------------------------------------------------------------------------

// GET /admin/sellers?status=pending|approved|rejected|all
export const listSellers = async (req, res) => {
  try {
    const status = req.query.status || "pending";
    const filter = { role: "seller" };

    if (status !== "all") {
      if (!["pending", "approved", "rejected"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status",
        });
      }
      filter.sellerStatus = status;
    }

    const sellers = await userModel
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(200);

    return res.status(200).json({
      success: true,
      sellers: sellers.map((seller) => ({
        id: seller._id,
        name: seller.name,
        email: seller.email,
        phone: seller.phone,
        shopName: seller.shopName,
        shopAddress: seller.shopAddress,
        gstNumber: seller.gstNumber,
        sellerStatus: seller.sellerStatus,
        createdAt: seller.createdAt,
      })),
    });
  } catch (error) {
    console.error("List sellers error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not load sellers",
    });
  }
};

// PATCH /admin/sellers/:id   { status: "approved" | "rejected" }
export const reviewSeller = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid seller ID",
      });
    }

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected",
      });
    }

    const seller = await userModel.findOneAndUpdate(
      { _id: id, role: "seller" },
      { $set: { sellerStatus: status } },
      { returnDocument: "after" }
    );

    if (!seller) {
      return res.status(404).json({
        success: false,
        message: "Seller not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Seller ${status}`,
      seller: { id: seller._id, sellerStatus: seller.sellerStatus },
    });
  } catch (error) {
    console.error("Review seller error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Could not update the seller",
    });
  }
};
