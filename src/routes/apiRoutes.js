const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const viewerController = require("../controllers/viewerController");
const creatorController = require("../controllers/creatorController");
const auth = require("../middlewares/authMiddleware");
const { fileUpload, uploadSingle, uploadContent } = require("../config/multer");

router.post("/user/login", userController.login);
router.post("/user/otp-verified", userController.otpVerified);
router.post("/user/resend-otp", userController.resendOTP);
router.post(
  "/user/createWishlist",
  auth.authMiddleware,
  userController.createWishlist
);
router.get(
  "/user/getUserWishlist",
  auth.authMiddleware,
  userController.getUserWishlists
);
router.post(
  "/user/addToWishlist",
  auth.authMiddleware,
  userController.addContentToWishlist
);

//Viewer APIs
router.post(
  "/viewer/create",
  auth.authMiddleware,
  uploadSingle,
  viewerController.createViewer
);
router.get(
  "/viewer/getDetail",
  auth.authMiddleware,
  viewerController.getViewerDetail
);

//Creator APIs
router.post(
  "/creator/create",
  auth.authMiddleware,
  creatorController.createCreator
);

router.get(
  "/creator/getDetail",
  auth.authMiddleware,
  creatorController.getCreatorDetail
);

router.post(
  "/creator/content/upload",
  auth.authMiddleware,
  fileUpload("content"),
  creatorController.uploadContent
);

router.get(
  "/creator/content/:contentId",
  auth.authMiddleware,
  creatorController.getContentById
);

// router.get(
//   "/creator/content",
//   auth.authMiddleware,
//   creatorController.getCreatorContent
// );

// // Playlist Management Routes
// router.post(
//   "/creator/playlists",
//   auth.authMiddleware,
//   creatorController.createPlaylist
// );

// router.get(
//   "/creator/playlists",
//   auth.authMiddleware,
//   creatorController.getCreatorPlaylists
// );

// router.get(
//   "/creator/playlists/:playlistId",
//   auth.authMiddleware,
//   creatorController.getPlaylist
// );

// router.put(
//   "/creator/playlists/:playlistId",
//   auth.authMiddleware,
//   creatorController.updatePlaylist
// );

// router.delete(
//   "/creator/playlists/:playlistId",
//   auth.authMiddleware,
//   creatorController.deletePlaylist
// );

// router.post(
//   "/creator/playlists/:playlistId/contents/:contentId",
//   auth.authMiddleware,
//   creatorController.addToPlaylist
// );

// router.put(
//   "/creator/playlists/:playlistId/reorder",
//   auth.authMiddleware,
//   creatorController.reorderPlaylist
// );

module.exports = router;
