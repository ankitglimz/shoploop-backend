const express = require("express");
const router = express.Router();
const userController = require("../controllers/userController");
const viewerController = require("../controllers/viewerController");
const creatorController = require("../controllers/creatorController");
const videoController = require("../controllers/videoController");
const orderController = require("../controllers/orderController");
const auth = require("../middlewares/authMiddleware");
const { fileUpload, uploadSingle, uploadContent } = require("../config/multer");
const notificationController = require("../controllers/notificationController");
const googleAuthController = require("../controllers/googleAuthController");
const appleAuthController = require("../controllers/appleAuthController");
const searchController = require("../controllers/searchController");
const homepageController = require("../controllers/homepageController");
const creatorDashboardController = require("../controllers/creatorDashboardController");
const reelsController = require("../controllers/reelsController");
const mediaCallbackController = require("../controllers/mediaCallbackController");
const blockController = require("../controllers/blockController");
const reportController = require("../controllers/reportController");
const applePaymentController = require("../controllers/applePaymentController");
const walletController = require("../controllers/walletController");
const sellerController = require("../controllers/sellerController");
const sellerLeadController = require("../controllers/sellerLeadController");

// Apple Payment Route
router.post(
  "/payment/apple/verify",
  auth.authMiddleware,
  applePaymentController.verifyPurchase
);

router.get(
  "/payment/apple/subscription-status",
  auth.authMiddleware,
  applePaymentController.getAppleSubscriptionStatus
);

// App Store Server Notifications V2 (no auth)
router.post(
  "/payment/apple/notifications",
  applePaymentController.handleServerNotification
);

router.post(
  "/payment/apple/restore",
  auth.authMiddleware,
  applePaymentController.restorePurchase
);

// Search Route
router.get("/search", searchController.search);

// Search Analytics Routes
router.post("/search/log-click", searchController.logSearchClick);
router.get(
  "/search/analytics",
  auth.authMiddleware,
  searchController.getSearchAnalytics
);

router.get("/check-auth", userController.checkAuthentication); //Checked
// router.get("/user/meta", videoController.meta);
// router.get(
//   "/video/streaming-url/:contentId",
//   auth.authMiddleware,
//   videoController.getStreamingUrl
// );
router.post("/user/login", userController.login); //Checked
router.post("/user/otp-verified", userController.otpVerified); //Checked
router.post("/user/resend-otp", userController.resendOTP); //Checked

// Google Auth
router.post("/auth/google/signin", googleAuthController.signin);
router.post("/auth/google/link", auth.authMiddleware, googleAuthController.link);
router.post("/auth/google/unlink", auth.authMiddleware, googleAuthController.unlink);

// Apple Auth
router.post("/auth/apple/signin", appleAuthController.signin);
router.post("/auth/apple/link", auth.authMiddleware, appleAuthController.link);
router.post("/auth/apple/unlink", auth.authMiddleware, appleAuthController.unlink);

// Public device token registration (no full authMiddleware; only auth_token/uuid)
router.post(
  "/notifications/register-token-public",
  notificationController.registerTokenPublic
);

router.post(
  "/notifications/register-token",
  auth.authMiddleware,
  notificationController.registerToken
);

router.post(
  "/notifications/send-test",
  auth.authMiddleware,
  notificationController.sendTest
);

// Notification preferences
router.get(
  "/notifications/preferences",
  auth.authMiddleware,
  notificationController.getPreferences
);
router.post(
  "/notifications/preferences",
  auth.authMiddleware,
  notificationController.updatePreferences
);

// Notification scheduler
router.post(
  "/notifications/schedule",
  auth.authMiddleware,
  notificationController.scheduleNotification
);
router.get(
  "/notifications/schedule/:id",
  auth.authMiddleware,
  notificationController.getScheduledNotification
);

// Public open / redirect endpoints (for in-app browser)
router.get("/open/content/:contentId", userController.openContent);
router.get("/open/wishlist/:token", userController.openSharedWishlist);
router.get("/open/seller/:sellerId", sellerController.openSellerWebsite);
router.post(
  "/notifications/schedule/:id/cancel",
  auth.authMiddleware,
  notificationController.cancelScheduledNotification
);

router.post(
  "/user/createWishlist",
  auth.authMiddleware,
  userController.createWishlist
);

// E-Marketing seller onboarding leads
router.post("/seller-leads/submit", sellerLeadController.submitLead);
router.get(
  "/seller-leads",
  auth.authMiddleware,
  sellerLeadController.listLeads
);

// Shareable / collaborative wishlist
router.post(
  "/user/wishlist/:wishlist_id/share",
  auth.authMiddleware,
  userController.createWishlistShareLink
);
router.get("/wishlist/shared/:token", userController.getSharedWishlist);
router.post(
  "/wishlist/shared/:token/items",
  auth.authMiddleware,
  userController.addToSharedWishlist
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

router.put(
  "/user/wishlist/:wishlist_id",
  auth.authMiddleware,
  userController.updateWishlist
);

router.delete(
  "/user/wishlist/:wishlist_id",
  auth.authMiddleware,
  userController.deleteWishlist
);

router.delete(
  "/user/remove-content/wishlist",
  auth.authMiddleware,
  userController.removeContentsFromWishlist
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

router.get("/user/content/:content_id/likes", userController.getContentLikes);

router.get(
  "/user-interactions/content/:content_id",
  auth.authMiddleware,
  userController.getUserContentInteractions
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

router.get(
  "/user/purchased-content",
  auth.authMiddleware,
  userController.getUserPurchasedContent
);

//Viewer APIs
router.post(
  "/viewer/create",
  auth.authMiddleware,
  fileUpload("single"),
  viewerController.createViewer
);
router.get(
  "/viewer/getDetail",
  auth.authMiddleware,
  viewerController.getViewerDetail
);

router.put(
  "/viewer/update",
  auth.authMiddleware,
  viewerController.updateViewer
);

// router.delete(
//   "/viewer/delete",
//   auth.authMiddleware,
//   viewerController.deleteViewer
// );

//Creator APIs
router.post(
  "/creator/create",
  auth.authMiddleware,
  creatorController.createCreator
);

// Seller APIs (aliases of Creator APIs)
router.post(
  "/seller/create",
  auth.authMiddleware,
  creatorController.createCreator
);

// Seller Profile APIs (new Seller model)
router.post(
  "/seller/profile/create",
  auth.authMiddleware,
  sellerController.createSeller
);
router.get(
  "/seller/profile/getDetail",
  auth.authMiddleware,
  sellerController.getSellerDetail
);
router.put(
  "/seller/profile/update",
  auth.authMiddleware,
  sellerController.updateSeller
);
router.get(
  "/seller/profile/getDetail/:sellerId",
  sellerController.getSellerDetailById
);

router.get(
  "/creator/getDetail",
  auth.authMiddleware,
  creatorController.getCreatorDetail
);

router.get(
  "/seller/getDetail",
  auth.authMiddleware,
  creatorController.getCreatorDetail
);

router.get(
  "/creator/getDetail/:creatorId",
  creatorController.getCreatorDetailById
);

router.get(
  "/seller/getDetail/:creatorId",
  creatorController.getCreatorDetailById
);

router.put(
  "/creator/update",
  auth.authMiddleware,
  creatorController.updateCreator
);

router.put(
  "/seller/update",
  auth.authMiddleware,
  creatorController.updateCreator
);

router.delete("/user/delete", auth.authMiddleware, userController.deleteUser);

router.get(
  "/creator/watch-hours",
  auth.authMiddleware,
  creatorController.getCreatorWatchHours
);

router.post(
  "/creator/content/upload",
  (req, res, next) => {
    console.log("✅ HIT /creator/content/upload", {
      method: req.method,
      url: req.originalUrl,
      ct: req.headers["content-type"],
    });
    next();
  },
  auth.authMiddleware,
  fileUpload("content"),
  creatorController.uploadContent
);

router.post(
  "/seller/content/upload",
  auth.authMiddleware,
  fileUpload("content"),
  creatorController.uploadContent
);

// Watch History Routes
router.post(
  "/user/watch-history",
  auth.authMiddleware,
  userController.updateWatchHistory
);

router.get(
  "/user/watch-history",
  auth.authMiddleware,
  userController.getUserWatchHistory
);

router.get(
  "/user/continue-watching",
  auth.authMiddleware,
  userController.getContinueWatching
);

router.delete(
  "/user/watch-history/:historyId",
  auth.authMiddleware,
  userController.clearWatchHistory
);

// Get content by ID
router.get("/creator/content/:contentId", creatorController.getContentById);

router.get("/seller/content/:contentId", creatorController.getContentById);

router.delete(
  "/creator/content/:contentId",
  auth.authMiddleware,
  creatorController.deleteContent
);

router.delete(
  "/seller/content/:contentId",
  auth.authMiddleware,
  creatorController.deleteContent
);

// router.get("/content", auth.authMiddleware, creatorController.getAllContent);
router.get("/content", creatorController.getAllContent);

router.get(
  "/creator/content",
  auth.authMiddleware,
  creatorController.getCreatorContent
);

router.get(
  "/seller/content",
  auth.authMiddleware,
  creatorController.getCreatorContent
);

// Playlist Management Routes
router.post(
  "/creator/playlists",
  auth.authMiddleware,
  creatorController.createPlaylist
);

router.delete(
  "/creator/delete-content/playlists",
  auth.authMiddleware,
  creatorController.deletePlaylistContent
);

router.get(
  "/creator/playlists",
  auth.authMiddleware,
  creatorController.getCreatorPlaylists
);

router.get(
  "/creator/playlists/:playlistId",
  auth.authMiddleware,
  creatorController.getPlaylist
);

router.put(
  "/creator/playlists/:playlistId",
  auth.authMiddleware,
  creatorController.updatePlaylist
);

router.delete(
  "/creator/playlists/:playlistId",
  auth.authMiddleware,
  creatorController.deletePlaylist
);

router.post(
  "/creator/playlists/:playlistId/contents/:contentId",
  auth.authMiddleware,
  creatorController.addToPlaylist
);

router.put(
  "/creator/playlists/:playlistId/reorder",
  auth.authMiddleware,
  creatorController.reorderPlaylist
);

router.post(
  "/order/create-order",
  auth.authMiddleware,
  orderController.createRazorpayOrder
);

router.post(
  "/order/verify-payment",
  auth.authMiddleware,
  orderController.verifyPayment
);

// Wallet
router.post(
  "/wallet/ensure-account",
  auth.authMiddleware,
  walletController.ensureAccount
);
router.get(
  "/wallet/balance",
  auth.authMiddleware,
  walletController.getBalance
);
router.post(
  "/wallet/credit",
  auth.authMiddleware,
  walletController.credit
);
router.post(
  "/wallet/debit",
  auth.authMiddleware,
  walletController.debit
);
router.post(
  "/wallet/purchase",
  auth.authMiddleware,
  walletController.purchase
);
router.get(
  "/wallet/transactions",
  auth.authMiddleware,
  walletController.transactions
);

router.post(
  "/user/track-activity",
  auth.authMiddleware,
  userController.trackUserActivity
);

router.get("/user/save-count/:contentId", userController.getContentSaveCount);

router.post("/user/share-count", auth.authMiddleware, userController.addShare);
router.post(
  "/user/share-link",
  auth.authMiddleware,
  userController.getContentShareLink
);

router.get("/user/share-count/:contentId", userController.getShareCount);

router.post(
  "/update-profile-picture",
  auth.authMiddleware,
  fileUpload("single"),
  userController.updateProfilePicture
);

router.get(
  "/creator/earnings",
  auth.authMiddleware,
  creatorController.getEarnings
);

router.get("/homepage-data/:content_id", homepageController.getHomepageData);
router.get(
  "/creator/dashboard",
  auth.authMiddleware,
  creatorDashboardController.getDashboardData
);

router.get("/reels", auth.authMiddleware, reelsController.getReelsFeed);

// POST /viewer/reels/impression
router.post(
  "/reels/impression",
  auth.authMiddleware,
  reelsController.logReelImpression
);

router.post(
  "/media/teaser-complete",
  mediaCallbackController.handleTeaserComplete
);

// Blocks
router.post("/blocks", auth.authMiddleware, blockController.block);
router.delete("/blocks", auth.authMiddleware, blockController.unblock);
router.get("/blocks", auth.authMiddleware, blockController.listMyBlocks);
router.get(
  "/block/is-blocked/:creator_id",
  auth.authMiddleware,
  blockController.isBlocked
);

// Reports
router.post("/reports", auth.authMiddleware, reportController.createReport);
router.get("/reports/me", auth.authMiddleware, reportController.listMyReports);

// Admin (protect with admin middleware)
router.get(
  "/admin/reports",
  auth.authMiddleware,
  reportController.adminListReports
);
router.patch(
  "/admin/reports/:id",
  auth.authMiddleware,
  reportController.adminUpdateReport
);

router.post(
  "/creator/content/publish",
  auth.authMiddleware,
  creatorController.publish
);

router.post(
  "/creator/content/create-draft",
  auth.authMiddleware,
  creatorController.createDraft
);

module.exports = router;
