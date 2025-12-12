// upload.middleware.js
const fs = require("fs");
const path = require("path");
const multer = require("multer");

// Use disk storage to avoid buffering entire file in memory
const TEMP_DIR = process.env.UPLOAD_DIR || "/tmp/uploads";
fs.mkdirSync(TEMP_DIR, { recursive: true });

// Make filenames safe
const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

// Disk storage configuration
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, TEMP_DIR),
  filename: (_req, file, cb) =>
    cb(null, `${Date.now()}_${safeName(file.originalname)}`),
});

// Basic multer setup (no file filter)
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 * 1024, // 2GB per file
    files: 8,
    fields: 25,
  },
});

/**
 * File upload middleware
 * @param {"single"|"content"} type
 */
exports.fileUpload = (type = "single") => {
  switch (type) {
    case "single":
      return upload.single("profile_image");
    case "content":
      return upload.fields([
        { name: "video", maxCount: 1 },
        { name: "thumbnail", maxCount: 1 },
        { name: "teaser", maxCount: 5 },
      ]);
    default:
      return upload.none();
  }
};

// Backward compatibility
exports.uploadSingle = upload.single("profile_image");
exports.uploadContent = upload.fields([
  { name: "video", maxCount: 1 },
  { name: "thumbnail", maxCount: 1 },
  { name: "teaser", maxCount: 5 },
]);
exports.upload = upload;
