// upload.middleware.js
const fs = require("fs");
const path = require("path");
const multer = require("multer");

// Use disk storage to avoid buffering entire file in memory
const TEMP_DIR = process.env.UPLOAD_DIR || "/tmp/uploads";
fs.mkdirSync(TEMP_DIR, { recursive: true });

// Progress log frequency
const LOG_EVERY_BYTES =
  Number(process.env.UPLOAD_LOG_EVERY_BYTES) || 10 * 1024 * 1024; // 10MB
const LOG_EVERY_MS = Number(process.env.UPLOAD_LOG_EVERY_MS) || 5000; // 5s fallback

// Make filenames safe
const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, "_");

function formatBytes(bytes) {
  if (!bytes || bytes < 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

/**
 * Wrap a multer storage engine to log upload progress per file.
 * Works with multer.diskStorage (and any storage that uses file.stream).
 */
function withProgress(baseStorage) {
  return {
    _handleFile(req, file, cb) {
      const startedAt = Date.now();
      let bytes = 0;
      let lastLoggedBytes = 0;
      let lastLoggedAt = Date.now();

      // If you want to identify the file in logs
      const label = `${file.fieldname}:${file.originalname}`;

      const maybeLog = (force = false) => {
        const now = Date.now();
        const deltaBytes = bytes - lastLoggedBytes;
        const deltaMs = now - lastLoggedAt;

        if (force || deltaBytes >= LOG_EVERY_BYTES || deltaMs >= LOG_EVERY_MS) {
          const elapsed = ((now - startedAt) / 1000).toFixed(1);
          console.log(
            `[multer][progress] ${label} uploaded=${formatBytes(
              bytes
            )} elapsed=${elapsed}s`
          );
          lastLoggedBytes = bytes;
          lastLoggedAt = now;
        }
      };

      const onData = (chunk) => {
        bytes += chunk.length;
        maybeLog(false);
      };

      const onEnd = () => {
        maybeLog(true);
        const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
        console.log(
          `[multer][complete] ${label} total=${formatBytes(
            bytes
          )} time=${elapsed}s`
        );
      };

      const onError = (err) => {
        console.error(`[multer][stream-error] ${label}`, err);
      };

      // Attach progress listeners BEFORE base storage pipes the stream
      file.stream.on("data", onData);
      file.stream.on("end", onEnd);
      file.stream.on("error", onError);

      // Delegate to original disk storage
      baseStorage._handleFile(req, file, (err, info) => {
        // Cleanup listeners to avoid leaks
        file.stream.off("data", onData);
        file.stream.off("end", onEnd);
        file.stream.off("error", onError);

        cb(err, info);
      });
    },

    _removeFile(req, file, cb) {
      baseStorage._removeFile(req, file, cb);
    },
  };
}

// Disk storage configuration (with logs)
const baseDiskStorage = multer.diskStorage({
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

// Wrap diskStorage with progress logging ✅
const storage = withProgress(baseDiskStorage);

// Basic multer setup (add fileFilter logs)
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 * 1024, // 10GB
    files: 8,
    fields: 25,
  },
  fileFilter: (req, file, cb) => {
    console.log(
      `[multer][fileFilter] start field=${file.fieldname} original=${file.originalname} mimetype=${file.mimetype}`
    );
    cb(null, true);
  },
});

// Optional: log multer limit errors (useful)
function attachMulterLimitLogging(req) {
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
