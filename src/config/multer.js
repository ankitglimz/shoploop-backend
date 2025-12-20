const multer = require("multer");
const { s3MulterStorage } = require("../middlewares/s3MulterStorage");

const BUCKET = process.env.AWS_S3_BUCKET;

// If your bucket has ACLs disabled ("Bucket owner enforced"), set this to empty/undefined
const ACL = process.env.AWS_S3_ACL || "public-read";

const upload = multer({
  storage: s3MulterStorage({
    bucket: BUCKET,
    prefix: "uploads", // change if you want: videos/, thumbnails/, etc.
    acl: ACL, // set undefined if ACLs disabled
    partSize: 10 * 1024 * 1024,
    queueSize: 2,

    // ✅ Optional metadata per file (be careful: fields must arrive before file)
    getMetadata: (req, file) => {
      // Example: client must send these fields BEFORE file in FormData
      const contentId = req.body?.content_id || req.body?.["content-id"];
      const ownerId = req.body?.owner_id || req.body?.["owner-id"];
      const teaserIndex = req.body?.teaser_index || req.body?.["teaser-index"];

      // You can also decide metadata by file.fieldname
      return {
        "content-id": contentId || "",
        "owner-id": ownerId || "",
        "teaser-index":
          file.fieldname === "teaser" ? teaserIndex || "" : teaserIndex || "",
      };
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024 * 1024, // 10GB (your comment said 2GB but value is 10GB)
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
