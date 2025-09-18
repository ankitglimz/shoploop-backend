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

// Like and Comment Routes
router.post(
  "/user/content/like",
  auth.authMiddleware,
  userController.likeContent
);

router.post(
  "/user/content/comment",
  auth.authMiddleware,
  userController.addComment
);

router.get(
  "/user/content/:content_id/comments",
  userController.getContentComments
);

router.get(
  "/user/content/:content_id/likes",
  userController.getContentLikes
);

router.get(
  "/user/liked-content",
  auth.authMiddleware,
  userController.getUserLikedContent
);

router.delete(
  "/user/comment/:comment_id",
  auth.authMiddleware,
  userController.deleteComment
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

router.post(
  "/creator/content/smart-upload",
  auth.authMiddleware,
  fileUpload("content"),
  creatorController.uploadContent
);

// Get content by ID
router.get(
  "/creator/content/:contentId",
  auth.authMiddleware,
  creatorController.getContentById
);

/**
 * @swagger
 * /api/creator/content:
 *   get:
 *     summary: Get paginated content list with filtering and sorting
 *     tags: [Content]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of items per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           default: created_at
 *         description: Field to sort by (e.g., created_at, title, etc.)
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [ASC, DESC]
 *           default: DESC
 *         description: Sort order (ASC or DESC)
 *       - in: query
 *         name: creatorId
 *         schema:
 *           type: string
 *         description: Filter by creator ID
 *       - in: query
 *         name: isPaid
 *         schema:
 *           type: boolean
 *         description: Filter by paid/free content
 *       - in: query
 *         name: adult
 *         schema:
 *           type: boolean
 *         description: Filter adult content
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for title/description
 *     responses:
 *       200:
 *         description: Successfully retrieved content list
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Content'
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                           example: 100
 *                         page:
 *                           type: integer
 *                           example: 1
 *                         limit:
 *                           type: integer
 *                           example: 10
 *                         totalPages:
 *                           type: integer
 *                           example: 10
 *       500:
 *         description: Server error
 */
router.get(
  "/creator/content",
  auth.authMiddleware,
  creatorController.getContentList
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
