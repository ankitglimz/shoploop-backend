// upload.middleware.js
const fs = require("fs");
const path = require("path");
const multer = require("multer");

// Use disk storage to avoid buffering entire file in memory
const TEMP_DIR = process.env.UPLOAD_DIR || "/tmp/uploads";
fs.mkdirSync(TEMP_DIR, { recursive: true });

// Make filenames safe
const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

// Disk storage configuration (with logs)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    console.log(
      `[multer][destination] field=${file.fieldname} original=${file.originalname} -> ${TEMP_DIR}`
    );
    cb(null, TEMP_DIR);
  },
  filename: (req, file, cb) => {
    const finalName = `${Date.now()}_${safeName(file.originalname)}`;
    const fullPath = path.join(TEMP_DIR, finalName);

    console.log(
      `[multer][filename] field=${file.fieldname} original=${file.originalname} -> ${finalName}`
    );
    console.log(`[multer][path] will write to: ${fullPath}`);

    cb(null, finalName);
  },
});

// Basic multer setup (add fileFilter logs)
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 * 1024, // 10GB (your comment said 2GB; this is 10GB)
    files: 8,
    fields: 25,
  },
  fileFilter: (req, file, cb) => {
    // This fires when multer starts handling a file field
    console.log(
      `[multer][fileFilter] start field=${file.fieldname} original=${file.originalname} mimetype=${file.mimetype}`
    );
    cb(null, true);
  },
});

// Optional: log multer limit errors (very useful)
function attachMulterLimitLogging(req) {
  // 'limit' event is emitted by busboy (used under multer) on the req
  req.on("limit", () => {
    console.warn("[multer][limit] Reached configured upload limit");
  });
}

// Optional: request-level timing wrapper
function withUploadLogs(mw) {
  return (req, res, next) => {
    const start = Date.now();
    console.log(`[upload] incoming ${req.method} ${req.originalUrl}`);

    attachMulterLimitLogging(req);

    mw(req, res, (err) => {
      const ms = Date.now() - start;

      if (err) {
        console.error(`[upload] FAILED in ${ms}ms`, err);
      } else {
        console.log(
          `[upload] DONE in ${ms}ms files=`,
          req.files || req.file || null
        );
      }
      next(err);
    });
  };
}

/**
 * File upload middleware
 * @param {"single"|"content"} type
 */
exports.fileUpload = (type = "single") => {
  switch (type) {
    case "single":
      return withUploadLogs(upload.single("profile_image"));
    case "content":
      return withUploadLogs(
        upload.fields([
          { name: "video", maxCount: 1 },
          { name: "thumbnail", maxCount: 1 },
          { name: "teaser", maxCount: 5 },
        ])
      );
    default:
      return withUploadLogs(upload.none());
  }
};

// Backward compatibility (wrapped)
exports.uploadSingle = withUploadLogs(upload.single("profile_image"));
exports.uploadContent = withUploadLogs(
  upload.fields([
    { name: "video", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
    { name: "teaser", maxCount: 5 },
  ])
);
exports.upload = upload;
