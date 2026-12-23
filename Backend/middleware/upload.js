import multer from "multer";
import path from "node:path";
import fs from "node:fs/promises";
import { randomBytes } from "node:crypto";

// All uploaded pictures are saved in  <backend folder>/uploads/<folder>/
export const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per picture

// Look at the first bytes of the file: only real JPG / PNG / WEBP pass.
// (A renamed .exe or .html file is rejected even if it ends in .png)
const detectType = (buffer) => {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return "png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return null;
};

const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 5 },
});

// Use in a route:  receiveImages("products", "images", 5)
//   folder   -> uploads/<folder>
//   field    -> the form field name that holds the file(s)
// After it runs, req.savedImages = ["/uploads/products/123-abc.jpg", ...]
export const receiveImages = (folder, field, maxCount) => [
  (req, res, next) => {
    parser.array(field, maxCount)(req, res, (error) => {
      if (!error) return next();

      const message =
        error.code === "LIMIT_FILE_SIZE"
          ? "Each picture must be 5 MB or smaller"
          : error.code === "LIMIT_UNEXPECTED_FILE" || error.code === "LIMIT_FILE_COUNT"
            ? `You can upload at most ${maxCount} picture(s) at a time`
            : "Could not read the upload";

      return res.status(400).json({ success: false, message });
    });
  },

  async (req, res, next) => {
    try {
      const files = req.files || [];

      if (files.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Choose at least one picture (form field name: "${field}")`,
        });
      }

      // Check every file BEFORE saving any
      const types = files.map((file) => detectType(file.buffer));

      if (types.some((type) => !type)) {
        return res.status(400).json({
          success: false,
          message: "Only JPG, PNG or WEBP pictures are allowed",
        });
      }

      const folderPath = path.join(UPLOAD_ROOT, folder);
      await fs.mkdir(folderPath, { recursive: true });

      req.savedImages = [];

      for (let index = 0; index < files.length; index += 1) {
        const name = `${Date.now()}-${randomBytes(8).toString("hex")}.${types[index]}`;
        await fs.writeFile(path.join(folderPath, name), files[index].buffer);
        req.savedImages.push(`/uploads/${folder}/${name}`);
      }

      return next();
    } catch (error) {
      console.error("Image save error:", error.message);
      return res.status(500).json({ success: false, message: "Could not save the pictures" });
    }
  },
];

// Delete a saved picture from disk (only inside the uploads folder)
export const removeImageFile = async (imagePath) => {
  if (typeof imagePath !== "string" || !imagePath.startsWith("/uploads/")) return;

  const target = path.resolve(UPLOAD_ROOT, imagePath.replace(/^\/uploads\//, ""));

  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return;

  try {
    await fs.unlink(target);
  } catch {
    // already gone - fine
  }
};
