// Creates an admin account directly in the database (no OTP, no app needed).
// Or, if the email already exists, turns it into an admin and sets a NEW password.
//
// Put this file in:  Backend/seed/createAdmin.js
// Run from the Backend folder:
//     node seed/createAdmin.js
import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizePhone = (value) => {
  const phone = value.trim().replace(/[\s()-]/g, "");
  if (/^[6-9]\d{9}$/.test(phone)) return `+91${phone}`;
  if (/^\+91[6-9]\d{9}$/.test(phone)) return phone;
  return null;
};

const rl = readline.createInterface({ input, output });

const run = async () => {
  console.log("\n=== Create / reset an ADMIN account ===\n");

  const name = (await rl.question("Name: ")).trim();
  const email = (await rl.question("Email: ")).trim().toLowerCase();
  const phoneRaw = await rl.question("Mobile (10 digits): ");
  const password = await rl.question("Password (8+ characters): ");

  if (name.length < 2) throw new Error("Name must be at least 2 characters");
  if (!EMAIL.test(email)) throw new Error("Enter a valid email");
  const phone = normalizePhone(phoneRaw);
  if (!phone) throw new Error("Enter a valid 10-digit Indian mobile number");
  if (password.length < 8) throw new Error("Password must be at least 8 characters");

  await connectDB();

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await User.findOne({ email });

  if (existing) {
    const answer = (
      await rl.question(
        `\n${email} already exists (role: ${existing.role}).\n` +
          "Make it an admin and set the new password? (yes/no): "
      )
    )
      .trim()
      .toLowerCase();

    if (answer !== "yes") {
      console.log("Cancelled. Nothing was changed.");
      return;
    }

    existing.role = "admin";
    existing.password = passwordHash;
    existing.isActive = true;
    existing.isVerified = true;
    existing.emailVerified = true;
    existing.sellerStatus = "not_applicable";
    await existing.save();
    console.log(`\nDone. ${email} is now an ADMIN with the new password.`);
    return;
  }

  const phoneTaken = await User.findOne({ phone });
  if (phoneTaken) {
    throw new Error(`That mobile number is used by ${phoneTaken.email}. Use that email, or another mobile.`);
  }

  await User.create({
    name,
    email,
    phone,
    password: passwordHash,
    role: "admin",
    isActive: true,
    isVerified: true,
    emailVerified: true,
    phoneVerified: true,
    verifiedVia: "email",
    sellerStatus: "not_applicable",
  });

  console.log(`\nDone. Admin created: ${email}`);
};

run()
  .catch((error) => {
    console.error("\nFailed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await mongoose.disconnect();
  });
