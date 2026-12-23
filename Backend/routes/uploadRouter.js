import express from "express";
import { protect, authorize } from "../middleware/authMiddleware.js";
import { receiveImages } from "../middleware/upload.js";
import {
  getHome,
  listCategories,
  listProducts,
  getProduct,
  createCategory,
  createBanner,
  createProduct,
  updateCategory,
  updateBanner,
  updateProduct,
  deleteCategory,
  deleteBanner,
  deleteProduct,
} from "../controllers/uploadController.js";

const router = express.Router();

// For updates: a picture is optional.
//   form-data request -> save the picture(s)
//   JSON request      -> text-only change, no picture
const optionalImages = (folder, field, max) => {
  const chain = receiveImages(folder, field, max);
  return (req, res, next) => {
    if (!req.is("multipart/form-data")) return next();
    chain[0](req, res, (err) => (err ? next(err) : chain[1](req, res, next)));
  };
};

// ---- READ (public) ----
router.get("/home", getHome);
router.get("/categories", listCategories);
router.get("/products", listProducts);
router.get("/products/:id", getProduct);

// ---- CREATE ----
router.post("/categories", protect, authorize("admin"), ...receiveImages("categories", "image", 1), createCategory);
router.post("/banners", protect, authorize("admin"), ...receiveImages("banners", "image", 1), createBanner);
router.post("/products", protect, authorize("seller", "admin"), ...receiveImages("products", "images", 5), createProduct);

// ---- UPDATE ----
router.put("/categories/:id", protect, authorize("admin"), optionalImages("categories", "image", 1), updateCategory);
router.put("/banners/:id", protect, authorize("admin"), optionalImages("banners", "image", 1), updateBanner);
router.put("/products/:id", protect, authorize("seller", "admin"), optionalImages("products", "images", 5), updateProduct);

// ---- DELETE ----
router.delete("/categories/:id", protect, authorize("admin"), deleteCategory);
router.delete("/banners/:id", protect, authorize("admin"), deleteBanner);
router.delete("/products/:id", protect, authorize("seller", "admin"), deleteProduct);

export default router;
