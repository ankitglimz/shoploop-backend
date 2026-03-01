const Joi = require("joi");
const jwt = require("jsonwebtoken");
const userValidation = require("../validations/userValidation");
const userRepository = require("../repositories/userRepository");
const uniqueGenerator = require("../utils/uniqueGenerator");
const authUserRepository = require("../repositories/authRepository");
const creatorRepository = require("../repositories/creatorRepository");
const Content = require("../models/content/content");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const DeviceToken = require("../models/user/deviceToken");
const { ensureEndpointArn } = require("../utils/pushService");

exports.checkAuthentication = async (req, res) => {
  const auth_token = req.headers.auth_token;
  const uuid = req.headers.uuid;

  //Check user auth token
  if (!auth_token) {
    return res.json({
      status: false,
      code: 401,
      error: "Token not found",
    });
  }

  //Check user code
  if (!uuid) {
    return res.json({
      status: false,
      code: 401,
      error: "UUID not found",
    });
  }

  // Verify the token
  const check_token = await authUserRepository.checkAuthentication(
    auth_token,
    uuid
  );
  if (check_token) {
    return res.json({
      status: true,
      code: 200,
      message: "Authenticated....",
    });
  } else {
    return res.json({
      status: false,
      code: 401,
      message: "Authentication Failed!",
    });
  }
};

exports.createWishlistShareLink = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { wishlist_id } = req.params;

    if (!wishlist_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "wishlist_id is required",
      });
    }

    const result = await userRepository.createOrRotateWishlistShare(
      uuid,
      Number(wishlist_id)
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message,
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      data: result.data,
      message: "Wishlist share link generated successfully",
    });
  } catch (error) {
    logger.logError("Error in createWishlistShareLink:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to generate wishlist share link",
    });
  }
};

exports.getSharedWishlist = async (req, res) => {
  try {
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "token is required",
      });
    }

    const result = await userRepository.getWishlistByShareToken(String(token));
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message,
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      data: result.data,
      message: "Shared wishlist fetched successfully",
    });
  } catch (error) {
    logger.logError("Error in getSharedWishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to fetch shared wishlist",
    });
  }
};

exports.addToSharedWishlist = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { token } = req.params;
    const { content_id } = req.body;

    if (!token) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "token is required",
      });
    }

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "content_id is required",
      });
    }

    const result = await userRepository.addContentToSharedWishlist(
      uuid,
      String(token),
      Number(content_id)
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message,
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      data: result.data,
      message: result.message,
    });
  } catch (error) {
    logger.logError("Error in addToSharedWishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to add to shared wishlist",
    });
  }
};

exports.openContent = async (req, res) => {
  try {
    const { contentId } = req.params;
    if (!contentId) return res.status(400).send("contentId is required");

    const content = await Content.findOne({ where: { content_id: contentId } });
    if (!content) return res.status(404).send("Content not found");

    const slug = content.title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-");

    const baseUrl = process.env.FRONTEND_BASE_URL || "https://www.glimznow.com";
    const t = req.query.t !== undefined && req.query.t !== null ? req.query.t : 0;
    const target = `${baseUrl}/video/${slug}?t=${t}`;
    return res.redirect(302, target);
  } catch (error) {
    logger.logError("Error in openContent:", error);
    return res.status(500).send("Failed to open content");
  }
};

exports.openSharedWishlist = async (req, res) => {
  try {
    const { token } = req.params;
    if (!token) return res.status(400).send("token is required");

    const baseUrl = process.env.FRONTEND_BASE_URL || "https://www.glimznow.com";
    const target = `${baseUrl}/wishlist/shared/${encodeURIComponent(token)}`;
    return res.redirect(302, target);
  } catch (error) {
    logger.logError("Error in openSharedWishlist:", error);
    return res.status(500).send("Failed to open shared wishlist");
  }
};
exports.login = async (req, res) => {
  const data = req.body;
  const { error } = userValidation.userSchema.validate(data);
  if (error)
    return res.json({
      status: false,
      code: 202,
      message: error.details[0].message,
    });

  try {
    const { mobile_no } = req.body;

    // BYPASS: For these numbers, don't send SMS; force OTP = 12345
    const BYPASS_NUMBERS = new Set(["8890668409"]);
    const isBypass = BYPASS_NUMBERS.has(String(mobile_no));
    const OTP = isBypass ? "1234" : uniqueGenerator.generateUniqueOTP();

    // OTP expiry (unchanged)
    const OTPExpireTime = moment()
      .add(5, "minutes")
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss");

    // Look up user
    const user = await userRepository.findUserByMobile(mobile_no);

    if (!user) {
      // Create user if not found
      const created_uuid = uniqueGenerator.generateUniqueCode();
      await userRepository.createUser(created_uuid, mobile_no);
      const getNewUser = await userRepository.findUserByMobile(mobile_no);

      const { user_id, uuid } = getNewUser;

      // Upsert OTP row
      const existingOTP = await userRepository.findOTPByUserId(user_id, uuid);
      if (existingOTP) {
        await userRepository.updateUserOTP(user_id, uuid, OTP, OTPExpireTime);
      } else {
        await userRepository.createUserOTP(user_id, uuid, OTP, OTPExpireTime);
      }

      // Send SMS only if not bypassed
      if (!isBypass) {
        const encodedOTP = encodeURIComponent(OTP);
        const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${process.env.SMS_API_KEY}&route=dlt&sender_id=GLNOW&message=197543&variables_values=${encodedOTP}| 5 minutes&flash=0&numbers=${getNewUser.mobile_no}`;
        axios
          .get(url)
          .then((response) => {
            if (response.data.return === false) {
              console.error("API Error:", response.data.message);
            }
          })
          .catch((err) => {
            console.error("SMS Error:", err.message);
          });
      }

      return res.json({
        status: true,
        code: 200,
        message: "New User registered, OTP has been sent successfully!",
        otp: OTP, // <-- returns 12345 for bypass numbers
        user: getNewUser,
      });
    } else {
      if (user.is_deleted == 1) {
        return res.json({
          status: true,
          code: 207,
          message:
            "Your account has been deleted. Please connect with a system admin.",
        });
      }

      const { user_id, uuid } = user;

      // Upsert OTP row
      const existingOTP = await userRepository.findOTPByUserId(user_id, uuid);
      if (existingOTP) {
        await userRepository.updateUserOTP(user_id, uuid, OTP, OTPExpireTime);
      } else {
        await userRepository.createUserOTP(user_id, uuid, OTP, OTPExpireTime);
      }

      // Send SMS only if not bypassed
      if (!isBypass) {
        const encodedOTP = encodeURIComponent(OTP);
        const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${process.env.SMS_API_KEY}&route=dlt&sender_id=GLNOW&message=197543&variables_values=${encodedOTP}| 5 minutes&flash=0&numbers=${user.mobile_no}`;
        axios
          .get(url)
          .then((response) => {
            if (response.data.return === false) {
              console.log("API Response:", response.data);
              console.error("API Error:", response.data.message);
            }
          })
          .catch((err) => {
            console.log("Error:", err.message);
            console.error("SMS Error:", err.message);
          });
      }

      return res.json({
        status: true,
        code: 200,
        message: "User updated, OTP has been sent successfully!",
        otp: OTP, // <-- returns 12345 for bypass numbers
        user,
      });
    }
  } catch (error) {
    logger.logError(error);
    console.log(error);
    return res.json({
      status: false,
      code: 500,
      message: "Server error",
    });
  }
};

// Like or unlike content
exports.likeContent = async (req, res) => {
  try {
    const { content_id } = req.body;
    console.log(content_id);
    const uuid = req.headers["uuid"];
    console.log(uuid);
    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }

    const result = await userRepository.likeContent(uuid, content_id);

    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message,
    });
  } catch (error) {
    logger.logError("Error in likeContent:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to process like action",
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const uuid = req.headers["uuid"];

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID and comment text are required",
      });
    }

    // Validate comment length
    if (comment.trim().length === 0) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Comment text cannot be empty",
      });
    }

    const newComment = await userRepository.addComment(
      uuid,
      content_id,
      comment.trim()
    );

    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: "Comment added successfully",
    });
  } catch (error) {
    logger.logError("Error in addComment:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to add comment",
    });
  }
};

// Get comments for content
exports.getContentComments = async (req, res) => {
  try {
    const { content_id } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }

    const result = await userRepository.getContentComments(
      content_id,
      page,
      limit
    );

    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: "Comments retrieved successfully",
    });
  } catch (error) {
    logger.logError("Error in getContentComments:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to fetch comments",
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;
    const uuid = req.headers.uuid;
    console.log("UUID in getContentLikes:", uuid);
    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = await userRepository.hasUserLiked(uuid, content_id);
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked,
      },
      message: "Like count retrieved successfully",
    });
  } catch (error) {
    logger.logError("Error in getContentLikes:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to get like count",
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(uuid, page, limit);

    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: "Liked content retrieved successfully",
    });
  } catch (error) {
    logger.logError("Error in getUserLikedContent:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to fetch liked content",
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const uuid = req.headers.uuid;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Comment ID is required",
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Comment not found",
      });
    }

    if (comment.uuid !== uuid) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: "You are not authorized to delete this comment",
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, uuid);

    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Comment not found or already deleted",
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Comment deleted successfully",
    });
  } catch (error) {
    console.log(error);
    logger.logError("Error in deleteComment:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to delete comment",
    });
  }
};

// OTP Verified
exports.otpVerified = async (req, res) => {
  try {
    const { mobile_no, otp } = req.body;

    // get current Date and Time Format as 'YYYY-MM-DD HH:MM:SS'
    let currentDateTime = moment()
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss");

    // numbers with fixed OTP
    const BYPASS_NUMBERS = new Set(["8890668409"]);

    // if bypass number, enforce OTP = "12345" without DB checks
    // if (BYPASS_NUMBERS.has(String(mobile_no))) {
    //   if (otp !== "1234") {
    //     return res.json({
    //       status: false,
    //       code: 201,
    //       message: "Invalid OTP!",
    //     });
    //   }
    // } else {
      // --- normal OTP flow ---
      const validOTP = await userRepository.validUserByOTP(mobile_no, otp);
      if (!validOTP) {
        return res.json({
          status: false,
          code: 201,
          message: "Invalid OTP!",
        });
      }
      const verifiedOTP = await userRepository.verifiedUserByOTP(
        mobile_no,
        otp,
        currentDateTime
      );
      if (!verifiedOTP) {
        return res.json({
          status: false,
          code: 202,
          message: "OTP Expired!",
        });
      }
  

    // Check if user exists
    let user = await userRepository.findUserByMobile(mobile_no);
    if (!user) {
      return res.json({
        status: false,
        code: 400,
        message: "Invalid mobile!",
      });
    }

    const { user_id, uuid } = user;

    // Generate JWT token
    const auth_token = jwt.sign({ user_id }, process.env.JWT_SECRET, {
      expiresIn: "1h",
    });

    // Check User Auth Token
    const existingAuth = await userRepository.findAuthByUserId(user_id);
    if (existingAuth) {
      await userRepository.updateUserAuth(user_id, auth_token);
    } else {
      await userRepository.createUserAuth(user_id, uuid, auth_token);
    }

    // Register Device Token if provided
    const { token, platform, app_version } = req.body;
    if (token && platform) {
      try {
        const ensured = await ensureEndpointArn({ platform, token });
        let endpoint_arn = null;

        if (ensured.ok) {
          endpoint_arn = ensured.endpointArn;
        } else {
          console.error("Failed to ensure endpoint ARN:", ensured.code);
        }

        const [row, created] = await DeviceToken.findOrCreate({
          where: { token },
          defaults: {
            user_uuid: uuid,
            platform,
            token,
            endpoint_arn: endpoint_arn,
            app_version,
            last_seen_at: new Date(),
          },
        });

        if (!created) {
          const updateData = {
            user_uuid: uuid,
            platform,
            app_version,
            last_seen_at: new Date(),
            is_deleted: 0,
          };
          if (endpoint_arn) {
            updateData.endpoint_arn = endpoint_arn;
          }
          await row.update(updateData);
        }
      } catch (tokenError) {
        console.error(
          "Error registering device token during login:",
          tokenError
        );
      }
    }

    return res.json({
      status: true,
      code: 200,
      message: "OTP verified successfully!",
      auth_token,
      uuid,
      user,
    });
  } catch (error) {
    console.error(error);
    logger.logError(error);
    return res.json({
      status: false,
      code: 500,
      message: "Server error",
    });
  }
};

// Resend OTP
exports.resendOTP = async (req, res) => {
  const { mobile_no } = req.body;

  const OTP = uniqueGenerator.generateUniqueOTP();

  try {
    // Check if user exists
    const user = await userRepository.findUserByMobile(mobile_no);
    if (!user)
      return res.json({
        status: false,
        code: 400,
        message: "Invalid mobile!",
      });
    // Generate JWT token
    const { user_id, uuid } = user; // Correctly access the user ID

    // Check User Auth Token and OTP
    const existingOTP = await userRepository.findOTPByUserId(user_id, uuid);
    // Create a new Date object for the current date and time
    let OTPExpireTime = moment()
      .add(1, "minute")
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss");

    if (existingOTP) {
      // Update existing authentication record
      await userRepository.updateUserOTP(user_id, uuid, OTP, OTPExpireTime);
    } else {
      // Create new authentication record
      await userRepository.createUserOTP(user_id, uuid, OTP, OTPExpireTime);
    }

    //Send OTP with Axios Method
    const Mobile = user.mobile_no;
    const encodedOTP = encodeURIComponent(OTP);

    // Construct the URL with correct parameters
    const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${process.env.SMS_API_KEY}&route=dlt&sender_id=GLNOW&message=197543&variables_values=${encodedOTP}| 5 minutes&flash=0&numbers=${Mobile}`;
    axios
      .get(url)
      .then((response) => {
        if (response.data.return === false) {
          console.error("API Error:", response.data.message);
        } else {
          console.log("API Response:", response.data);
        }
      })
      .catch((error) => {
        console.error("Error:", error.message);
      });

    return res.json({
      status: true,
      code: 200,
      message: "OTP has been sent successfully!",
      otp: OTP,
    });
  } catch (error) {
    console.error(error);
    logger.logError(error);
    return res.json({
      status: false,
      code: 500,
      message: "Server error",
    });
  }
};

exports.createWishlist = async (req, res) => {
  try {
    const { wishlist_name, content_id } = req.body;
    const uuid = req.headers["uuid"];
    const result = await userRepository.getUniqueWishlistName(
      uuid,
      wishlist_name
    );
    if (result) {
      return res.status(result.code || 409).json({
        status: false,
        code: result.code || 409,
        message: "Wishlist Already Exits!!",
        error: result.error,
      });
    }

    const wishlist = await userRepository.createWishlist(
      uuid,
      wishlist_name,
      content_id
    );
    if (!wishlist.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to create wishlist",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      code: 200,
      message: "Wishlist is Created",
      wishlist,
    });
  } catch (error) {
    logger.logError("Error creating wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.getUserWishlists = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserWishlists(uuid, page, limit);
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to fetch wishlist",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: result.message,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    logger.logError("Error fetching wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.addContentToWishlist = async (req, res) => {
  const { wishlist_id, content_id } = req.body;
  const uuid = req.headers["uuid"];
  try {
    const result = await userRepository.addContentToWishlist(
      uuid,
      wishlist_id,
      content_id
    );
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to add to wishlist",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: result.message,
      result,
    });
  } catch (error) {
    logger.logError("Error creating wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.updateWishlist = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { wishlist_id } = req.params;
    const { wishlist_name } = req.body;

    if (!wishlist_name) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Wishlist name is required",
      });
    }

    const result = await userRepository.updateWishlist(
      uuid,
      wishlist_id,
      wishlist_name
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to update wishlist",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Wishlist updated successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error updating wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.deleteWishlist = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { wishlist_id } = req.params;

    const result = await userRepository.deleteWishlist(uuid, wishlist_id);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to delete wishlist",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: result.message,
    });
  } catch (error) {
    logger.logError("Error deleting wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.updateWatchHistory = async (req, res) => {
  const uuid = req.headers.uuid;
  console.log("UUID in updateWatchHistory:", uuid);
  const { contentId, durationWatched, totalDuration } = req.body;
  try {
    const { user_id } = await userRepository.findUserByUUID(uuid);
    const { creator_id } = await creatorRepository.getCreatorIdUsingContentId(
      contentId
    );
    console.log("UserID in updateWatchHistory:", user_id);
    const result = await userRepository.updateWatchHistory(
      user_id,
      contentId,
      creator_id,
      durationWatched,
      totalDuration
    );
    console.log("Result in updateWatchHistory:", result);
    if (!result) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to store watch history",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "Watch History Stored!!",
      result,
    });
  } catch (error) {
    logger.logError("Error storing watch history:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.getUserWatchHistory = async (req, res) => {
  const uuid = req.headers.uuid;
  try {
    const { user_id } = await userRepository.findUserByUUID(uuid);
    const result = await userRepository.getUserWatchHistory(user_id);
    if (!result) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to fetch watch history",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "Watch History Fetched!!",
      result,
    });
  } catch (error) {
    logger.logError("Error fetching watch history:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.trackUserActivity = async (req, res) => {
  try {
    const uuid = req.headers.uuid;
    const { duration } = req.body; // duration in seconds

    if (!duration || isNaN(duration)) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Valid duration is required",
      });
    }

    // Update activity
    await userRepository.updateUserActivity(uuid, parseInt(duration));

    // Get updated user data to return metadata
    const user = await userRepository.findUserByUUID(uuid);

    if (!user) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "User not found",
      });
    }

    // Calculate engagement metrics
    const totalMinutes = Math.floor(user.total_spent_time / 60);
    const totalHours = (user.total_spent_time / 3600).toFixed(2);
    const avgSessionSeconds =
      user.login_count > 0
        ? Math.floor(user.total_spent_time / user.login_count)
        : 0;
    const avgSessionMinutes = Math.floor(avgSessionSeconds / 60);

    // Engagement level classification
    let engagementLevel = "low";
    if (avgSessionSeconds > 600) {
      // > 10 minutes avg
      engagementLevel = "high";
    } else if (avgSessionSeconds > 180) {
      // > 3 minutes avg
      engagementLevel = "medium";
    }

    // Get recent search logs for this user
    const SearchLog = require("../models/searchLogs/searchLog");
    let recentSearches = [];

    try {
      // Get recent 5 searches
      const searches = await SearchLog.findAll({
        where: { user_id: user.user_id },
        order: [["created_at", "DESC"]],
        limit: 5,
        attributes: ["query_text"],
      });

      recentSearches = searches.map((s) => s.query_text);
    } catch (searchError) {
      logger.logError("Error fetching search logs:", searchError);
      // Don't fail the request if search logs fail
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Activity tracked successfully",
      metadata: {
        engagement: {
          total_spent_time_seconds: user.total_spent_time,
          total_spent_time_minutes: totalMinutes,
          total_spent_time_hours: parseFloat(totalHours),
          login_count: user.login_count,
          average_session_seconds: avgSessionSeconds,
          average_session_minutes: avgSessionMinutes,
          engagement_level: engagementLevel,
        },
        recent_searches: recentSearches,
        last_updated: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.logError("Error tracking user activity:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.getContinueWatching = async (req, res) => {
  const uuid = req.headers.uuid;
  try {
    const { user_id } = await userRepository.findUserByUUID(uuid);
    const result = await userRepository.getContinueWatching(user_id);
    if (!result) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to fetch continue watching",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "Continue Watching Fetched!!",
      result,
    });
  } catch (error) {
    logger.logError("Error fetching continue watching:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.clearWatchHistory = async (req, res) => {
  const { historyId } = req.params;
  const uuid = req.headers.uuid;
  console.log(uuid);
  try {
    const { user_id } = await userRepository.findUserByUUID(uuid);
    const result = await userRepository.clearWatchHistory(user_id, historyId);
    if (!result) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to clear watch history",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "watch history cleared",
      result,
    });
  } catch (error) {
    console.log(error);
    logger.logError("Error clearing watch history:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get User Interactions for Content
exports.getUserContentInteractions = async (req, res) => {
  try {
    const { content_id } = req.params;
    const uuid = req.headers.uuid;
    console.log("UUID in getContentLikes:", uuid);
    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }

    const hasLiked = await userRepository.hasUserLiked(uuid, content_id);
    // console.log("Has Liked:", hasLiked);
    const inWishlist = await userRepository.isContentInUserWishlist(
      uuid,
      content_id
    );

    // console.log("In Wishlist:", inWishlist);
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        has_liked: hasLiked,
        has_saved: inWishlist,
      },
      message: "User Interaction retrieved successfully",
    });
  } catch (error) {
    logger.logError("Error in getUserContentInteraction:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to get user interaction",
    });
  }
};

exports.removeContentsFromWishlist = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { wishlist_id, content_ids } = req.body;
    const result = await userRepository.removeContentsFromWishlist(
      uuid,
      wishlist_id,
      content_ids
    );
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to remove content from wishlist",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: result.message,
      result,
    });
  } catch (error) {
    logger.logError("Error removing content from wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.getContentSaveCount = async (req, res) => {
  try {
    const { contentId } = req.params;
    if (!contentId) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }
    const saveCount = await userRepository.getSaveCount(contentId);
    return res.status(200).json({
      status: true,
      code: 200,
      save_count: saveCount,
      message: "Save count retrieved successfully",
    });
  } catch (error) {
    logger.logError("Error in getSaveCount:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to get save count",
    });
  }
};

exports.addShare = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { content_id, type } = req.body;
    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }
    const newShareCount = await userRepository.addShare(content_id, uuid, type);
    return res.status(200).json({
      status: true,
      code: 200,
      share_count: newShareCount,
      message: "Share count incremented successfully",
    });
  } catch (error) {
    logger.logError("Error in incrementShareCount:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to increment share count",
    });
  }
};

exports.getContentShareLink = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { contentId, teaser_index } = req.body;

    if (!contentId) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "contentId is required",
      });
    }
    const content = await Content.findOne({
      where: { content_id: contentId },
    });
    if (!content) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Content not found",
      });
    }
    const slug = content.title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "") // remove special chars
      .replace(/\s+/g, "-"); // replace spaces with -
    // Record the share
    // await userRepository.addShare(id, uuid, type);

    // Generate Link
    // You might want to move the base URL to an environment variable
    const baseUrl = process.env.FRONTEND_BASE_URL || "https://www.glimznow.com";
    const t = teaser_index !== undefined && teaser_index !== null ? teaser_index : 0;
    let link = `${baseUrl}/video/${slug}?t=${t}`;

    return res.status(200).json({
      status: true,
      code: 200,
      link: link,
      message: "Share link fetched successfully",
    });
  } catch (error) {
    logger.logError("Error in getShareLink:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to fetch share link",
    });
  }
};

exports.getShareCount = async (req, res) => {
  try {
    const { contentId } = req.params;
    console.log("Content ID in getShareCount:", contentId);
    if (!contentId) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }
    const shareCount = await userRepository.getShareCount(contentId);
    return res.status(200).json({
      status: true,
      code: 200,
      share_count: shareCount,
      message: "Share count retrieved successfully",
    });
  } catch (error) {
    logger.logError("Error in getShareCount:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to get share count",
    });
  }
};

exports.getUserPurchasedContent = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { content_id, playlist_id } = req.query;
    const result = await userRepository.getUserPurchasedContent(
      uuid,
      content_id || null,
      playlist_id || null
    );

    console.log(result);
    // if (!result) {
    //   return res.status(result.code || 500).json({
    //     status: false,
    //     message: "Failed to fetch purchased content",
    //     error: result.error,
    //   });
    // }
    return res.json({
      status: true,
      purchased: result.purchased,
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error fetching purchased content:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];

    const result = await userRepository.deleteUser(uuid);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to delete user account",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: result.message,
    });
  } catch (error) {
    logger.logError("Error deleting user:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.updateProfilePicture = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    // const { isCreator } = await userRepository.getUserDetail(uuid);
    // console.log(userRepository.getUserDetail(uuid));
    // console.log("isCreator:", isCreator);
    if (!req.file) {
      return res.status(400).json({
        status: false,
        message: "No file uploaded",
      });
    }
    const result = await userRepository.updateProfilePicture(uuid, req.file);
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to update profile picture",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "Profile picture updated successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error updating profile picture:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};
