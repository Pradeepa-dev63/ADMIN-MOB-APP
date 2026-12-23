import mongoose from "mongoose";

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, maxlength: 60 },
    emoji: { type: String, trim: true, default: "🛒" },
    image: { type: String, default: "" }, // "/uploads/categories/xxx.png"
    bg: { type: String, default: "#E8F6E3" },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("Category", categorySchema);
