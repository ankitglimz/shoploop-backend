// routes/upload.routes.js
const router = require("express").Router();
const uploadController = require("../controllers/uploadController");
const auth = require("../middlewares/authMiddleware"); // your auth middleware

router.post("/upload/init", auth.authMiddleware, uploadController.init);
router.post(
  "/upload/presign-part",
  auth.authMiddleware,
  uploadController.presignPart
);
router.post("/upload/complete", auth.authMiddleware, uploadController.complete);
router.post("/upload/abort", auth.authMiddleware, uploadController.abort);
router.post(
  "/upload/list-parts",
  auth.authMiddleware,
  uploadController.listParts
);

module.exports = router;
