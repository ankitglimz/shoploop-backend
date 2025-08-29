const multer = require("multer");
const path = require("path");

// Configure storage for multer
const storage = multer.memoryStorage(); // Use memory storage for S3 upload

const upload = multer({
  storage: storage,
});

/**
 * File upload middleware
 * @param {string} type - Type of upload: 'single' for profile image, 'content' for multiple files
 * @returns {Function} Multer middleware function
 */
exports.fileUpload = (type = "single") => {
  switch (type) {
    case "single":
      return upload.single("profile_image");
    case "content":
      return upload.fields([
        { name: "video", maxCount: 1 },
        { name: "thumbnail", maxCount: 1 },
        { name: "teaser", maxCount: 1 },
      ]);
    default:
      return upload.none();
  }
};

// For backward compatibility
exports.uploadSingle = upload.single("profile_image");
exports.uploadContent = upload.fields([
  { name: "video", maxCount: 1 },
  { name: "thumbnail", maxCount: 1 },
  { name: "teaser", maxCount: 1 },
]);
exports.upload = upload;
