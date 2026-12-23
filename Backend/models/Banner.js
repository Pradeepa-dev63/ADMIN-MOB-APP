import mongoose from "mongoose";

const bannerSchema = new mongoose.Schema(
  {
    kicker: { type: String, trim: true, default: "" },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    offerText: { type: String, trim: true, default: "" }, // e.g. "50% off"
    emoji: { type: String, trim: true, default: "" },
    image: { type: String, default: "" }, // "/uploads/banners/xxx.png"
    colors: {
      type: [String],
      default: ["#EAF7DF", "#C9E9B0"],
      validate: [(v) => v.length === 2, "colors needs exactly 2 values"],
    },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("Banner", bannerSchema);
