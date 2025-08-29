const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const viewerController = require("../controllers/viewerController");
const creatorController = require("../controllers/creatorController");
const auth = require("../middlewares/authMiddleware");
const { upload } = require("../config/multer");

router.post("/user/login", userController.login);
router.post("/user/otp-verified", userController.otpVerified);
router.post("/user/resend-otp", userController.resendOTP);

//Viewer APIs
router.post(
  "/viewer/create",
  auth.authMiddleware,
  upload.single("profile_image"),
  viewerController.createViewer
);

router.get("/viewer/getDetail", viewerController.getViewerDetail);

//Creator APIs
router.post(
  "/creator/create",
  auth.authMiddleware,
  creatorController.createCreator
);
// router.post(
//   "/user/update",
//   authUser.authUserMiddleware,
//   userController.updateUserDetails
// );

// router.post("/creator/login", creatorController.login);
// router.post("/creator/otp-Verified", creatorController.otpVerified);
// router.post("/creator/resend-otp", creatorController.resendOTP);
// router.post(
//   "/creator/update",
//   authCreator.authCreatorMiddleware,
//   creatorController.updateCreatorDetails
// );

module.exports = router;
