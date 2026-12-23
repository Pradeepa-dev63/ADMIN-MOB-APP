import mongoose from "mongoose";

const otpChallengeSchema = new mongoose.Schema(
  {
    // Optional: the user is created only AFTER the code is verified
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "new_user",
      index: true,
    },
    channel: {
      type: String,
      enum: ["email", "phone"],
      required: true,
    },
    destination: {
      type: String,
      required: true,
    },
    codeHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    resendCount: {
      type: Number,
      default: 0,
    },
    lastSentAt: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
    consumedAt: {
      type: Date,
      default: null,
    },

    // Sign-up details held temporarily until the code is verified.
    // The password is already hashed. This is removed when the code is used,
    // and the whole record is deleted automatically after expiresAt.
    signup: {
      name: String,
      email: String,
      phone: String,
      passwordHash: String,
      role: {
        type: String,
        enum: ["customer", "seller"],
      },
    },
  },
  { timestamps: true }
);

export default mongoose.model("OtpChallenge", otpChallengeSchema);
