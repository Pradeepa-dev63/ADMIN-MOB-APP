import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    unit: { type: String, trim: true, default: "1 pc" },
    price: { type: Number, required: true, min: 0 },
    off: { type: Number, default: 0, min: 0, max: 90 }, // discount percent
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    images: { type: [String], default: [] }, // ["/uploads/products/xxx.jpg"]
    emoji: { type: String, trim: true, default: "🛒" },
    isPopular: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: "new_user", default: null },
  },
  { timestamps: true }
);

productSchema.index({ name: "text" });

export default mongoose.model("Product", productSchema);
