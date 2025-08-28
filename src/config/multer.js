const multer = require("multer");
const path = require("path");

// Configure storage for multer
const storage = multer.memoryStorage(); // Use memory storage for S3 upload

exports.upload = multer({
  storage: storage,
  // limits: { fileSize: 30 * 1024 * 1024 }, // Limit file size (3MB here)
  // limits: {
  //   // tweak if needed
  //   // fileSize: 1024 * 1024 * 1024, // 1GB max per file (example)
  //   files: 3,
  // },
});
