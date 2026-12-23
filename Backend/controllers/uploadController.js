import mongoose from "mongoose";
import Banner from "../models/Banner.js";
import Category from "../models/category.js";
import Product from "../models/Product.js";
import { removeImageFile } from "../middleware/upload.js";

// ---------- helpers ----------
const cleanupImages = (req) => Promise.all((req.savedImages || []).map(removeImageFile));

const bad = async (req, res, message, status = 400) => {
  await cleanupImages(req); // don't keep pictures of a rejected request
  return res.status(status).json({ success: false, message });
};

const mrpOf = (price, off) => (off > 0 ? Math.round(price / (1 - off / 100)) : price);

const shapeCategory = (c) => ({
  id: String(c._id),
  name: c.name,
  emoji: c.emoji,
  image: c.image || "",
  bg: c.bg,
});

const shapeBanner = (b) => ({
  id: String(b._id),
  kicker: b.kicker,
  title: b.title,
  off: b.offerText,
  emoji: b.emoji,
  image: b.image || "",
  colors: b.colors,
});

const shapeProduct = (p) => ({
  id: String(p._id),
  name: p.name,
  unit: p.unit,
  price: p.price,
  off: p.off,
  mrp: mrpOf(p.price, p.off),
  emoji: p.emoji,
  image: p.images?.[0] || "",
  images: p.images || [],
  category: p.category ? String(p.category._id || p.category) : null,
});

const toNumber = (v, fallback) => {
  if (v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

// ---------- public ----------
export const getHome = async (req, res) => {
  try {
    const [banners, categories, products] = await Promise.all([
      Banner.find({ isActive: true }).sort({ order: 1, createdAt: 1 }).limit(10),
      Category.find({ isActive: true }).sort({ order: 1, name: 1 }).limit(12),
      Product.find({ isActive: true, isPopular: true }).sort({ createdAt: -1 }).limit(20),
    ]);

    res.json({
      success: true,
      banners: banners.map(shapeBanner),
      categories: categories.map(shapeCategory),
      products: products.map(shapeProduct),
    });
  } catch (error) {
    console.error("getHome:", error.message);
    res.status(500).json({ success: false, message: "Could not load the home data" });
  }
};

export const listCategories = async (req, res) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ order: 1, name: 1 });
    res.json({ success: true, categories: categories.map(shapeCategory) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load categories" });
  }
};

export const listProducts = async (req, res) => {
  try {
    const filter = { isActive: true };

    if (req.query.category) {
      if (!mongoose.isValidObjectId(req.query.category)) {
        return res.status(400).json({ success: false, message: "Invalid category" });
      }
      filter.category = req.query.category;
    }
    if (req.query.search) {
      // escape regex characters so the search text is treated as plain text
      const text = String(req.query.search).slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.name = { $regex: text, $options: "i" };
    }

    const products = await Product.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, products: products.map(shapeProduct) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Could not load products" });
  }
};

// ---------- admin ----------
export const createCategory = async (req, res) => {
  try {
    const { name, emoji, bg, order } = req.body;
    if (!name?.trim()) return bad(req, res, "Category name is required");

    const orderNo = toNumber(order, 0);
    if (Number.isNaN(orderNo)) return bad(req, res, "order must be a number");

    const category = await Category.create({
      name,
      emoji: emoji || undefined,
      bg: bg || undefined,
      order: orderNo,
      image: req.savedImages?.[0] || "",
    });

    res.status(201).json({ success: true, category: shapeCategory(category) });
  } catch (error) {
    await cleanupImages(req);

    if (error.code === 11000) {
      // which field collided? (the name, or a leftover index in the database)
      const field = Object.keys(error.keyPattern || {})[0];
      const message =
        field === "name"
          ? "That category already exists"
          : `Database index problem on "${field}". Remove that index in MongoDB.`;
      console.error("Duplicate key on category:", error.keyPattern, error.keyValue);
      return res.status(409).json({ success: false, message });
    }

    res.status(400).json({ success: false, message: error.message });
  }
};

export const createBanner = async (req, res) => {
  try {
    const { kicker, title, offerText, emoji, color1, color2, order } = req.body;
    if (!title?.trim()) return bad(req, res, "Banner title is required");

    const orderNo = toNumber(order, 0);
    if (Number.isNaN(orderNo)) return bad(req, res, "order must be a number");

    const banner = await Banner.create({
      kicker,
      title,
      offerText,
      emoji,
      colors: color1 && color2 ? [color1, color2] : undefined,
      order: orderNo,
      image: req.savedImages?.[0] || "",
    });

    res.status(201).json({ success: true, banner: shapeBanner(banner) });
  } catch (error) {
    await cleanupImages(req);
    res.status(400).json({ success: false, message: error.message });
  }
};

// ---------- seller or admin ----------
export const createProduct = async (req, res) => {
  try {
    const { name, unit, price, off, category, emoji, isPopular } = req.body;

    if (!name?.trim()) return bad(req, res, "Product name is required");

    const priceNo = toNumber(price, NaN);
    if (Number.isNaN(priceNo) || priceNo < 0) return bad(req, res, "A valid price is required");

    const offNo = toNumber(off, 0);
    if (Number.isNaN(offNo) || offNo < 0 || offNo > 90) return bad(req, res, "off must be 0 to 90");

    if (!mongoose.isValidObjectId(category)) return bad(req, res, "A valid category is required");
    if (!(await Category.exists({ _id: category }))) return bad(req, res, "Category not found", 404);

    const product = await Product.create({
      name,
      unit,
      price: priceNo,
      off: offNo,
      category,
      emoji: emoji || undefined,
      isPopular: isPopular === "true" || isPopular === true,
      images: req.savedImages || [],
      seller: req.user._id,
    });

    res.status(201).json({ success: true, product: shapeProduct(product) });
  } catch (error) {
    await cleanupImages(req);
    res.status(400).json({ success: false, message: error.message });
  }
};

// ---------- read one ----------
export const getProduct = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }
  const doc = await Product.findOne({ _id: req.params.id, isActive: true });
  if (!doc) return res.status(404).json({ success: false, message: "Not found" });
  res.json({ success: true, product: shapeProduct(doc) });
};

// ---------- updates ----------
// Text-only update: send JSON.  With a new picture: send form-data.
// A new picture REPLACES the old one(s), and the old file is deleted.
const toBool = (v) => v === true || v === "true";
const pick = (body, keys) =>
  Object.fromEntries(keys.filter((k) => body[k] !== undefined && body[k] !== "").map((k) => [k, body[k]]));

export const updateCategory = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(req, res, "Invalid id");
    const doc = await Category.findById(req.params.id);
    if (!doc) return bad(req, res, "Not found", 404);

    const changes = pick(req.body, ["name", "emoji", "bg"]);
    if (req.body.order !== undefined && req.body.order !== "") {
      const n = toNumber(req.body.order, NaN);
      if (Number.isNaN(n)) return bad(req, res, "order must be a number");
      changes.order = n;
    }
    if (req.body.isActive !== undefined) changes.isActive = toBool(req.body.isActive);

    const oldImage = doc.image;
    if (req.savedImages?.length) changes.image = req.savedImages[0];

    doc.set(changes);
    await doc.save();
    if (changes.image) await removeImageFile(oldImage);

    res.json({ success: true, category: shapeCategory(doc) });
  } catch (error) {
    await cleanupImages(req);
    const dup = error.code === 11000;
    res.status(dup ? 409 : 400).json({ success: false, message: dup ? "That name already exists" : error.message });
  }
};

export const updateBanner = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(req, res, "Invalid id");
    const doc = await Banner.findById(req.params.id);
    if (!doc) return bad(req, res, "Not found", 404);

    const changes = pick(req.body, ["kicker", "title", "offerText", "emoji"]);
    if (req.body.color1 && req.body.color2) changes.colors = [req.body.color1, req.body.color2];
    if (req.body.order !== undefined && req.body.order !== "") {
      const n = toNumber(req.body.order, NaN);
      if (Number.isNaN(n)) return bad(req, res, "order must be a number");
      changes.order = n;
    }
    if (req.body.isActive !== undefined) changes.isActive = toBool(req.body.isActive);

    const oldImage = doc.image;
    if (req.savedImages?.length) changes.image = req.savedImages[0];

    doc.set(changes);
    await doc.save();
    if (changes.image) await removeImageFile(oldImage);

    res.json({ success: true, banner: shapeBanner(doc) });
  } catch (error) {
    await cleanupImages(req);
    res.status(400).json({ success: false, message: error.message });
  }
};

export const updateProduct = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return bad(req, res, "Invalid id");
    const doc = await Product.findById(req.params.id);
    if (!doc) return bad(req, res, "Not found", 404);

    const isOwner = doc.seller && String(doc.seller) === String(req.user._id);
    if (req.user.role !== "admin" && !isOwner) {
      return bad(req, res, "You can edit only your own products", 403);
    }

    const changes = pick(req.body, ["name", "unit", "emoji"]);

    if (req.body.price !== undefined && req.body.price !== "") {
      const n = toNumber(req.body.price, NaN);
      if (Number.isNaN(n) || n < 0) return bad(req, res, "A valid price is required");
      changes.price = n;
    }
    if (req.body.off !== undefined && req.body.off !== "") {
      const n = toNumber(req.body.off, NaN);
      if (Number.isNaN(n) || n < 0 || n > 90) return bad(req, res, "off must be 0 to 90");
      changes.off = n;
    }
    if (req.body.category) {
      if (!mongoose.isValidObjectId(req.body.category)) return bad(req, res, "Invalid category");
      if (!(await Category.exists({ _id: req.body.category }))) return bad(req, res, "Category not found", 404);
      changes.category = req.body.category;
    }
    if (req.body.isPopular !== undefined) changes.isPopular = toBool(req.body.isPopular);
    if (req.body.isActive !== undefined) changes.isActive = toBool(req.body.isActive);

    const oldImages = doc.images;
    if (req.savedImages?.length) changes.images = req.savedImages;

    doc.set(changes);
    await doc.save();
    if (changes.images) await Promise.all(oldImages.map(removeImageFile));

    res.json({ success: true, product: shapeProduct(doc) });
  } catch (error) {
    await cleanupImages(req);
    res.status(400).json({ success: false, message: error.message });
  }
};

// ---------- deletes (remove the stored pictures too) ----------
export const deleteCategory = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }
  if (await Product.exists({ category: req.params.id })) {
    return res.status(409).json({ success: false, message: "Remove this category's products first" });
  }
  const doc = await Category.findByIdAndDelete(req.params.id);
  if (!doc) return res.status(404).json({ success: false, message: "Not found" });
  await removeImageFile(doc.image);
  res.json({ success: true });
};

export const deleteBanner = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }
  const doc = await Banner.findByIdAndDelete(req.params.id);
  if (!doc) return res.status(404).json({ success: false, message: "Not found" });
  await removeImageFile(doc.image);
  res.json({ success: true });
};

export const deleteProduct = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid id" });
  }
  const doc = await Product.findById(req.params.id);
  if (!doc) return res.status(404).json({ success: false, message: "Not found" });

  // a seller may delete only their own products
  const isOwner = doc.seller && String(doc.seller) === String(req.user._id);
  if (req.user.role !== "admin" && !isOwner) {
    return res.status(403).json({ success: false, message: "You can delete only your own products" });
  }

  await doc.deleteOne();
  await Promise.all(doc.images.map(removeImageFile));
  res.json({ success: true });
};
