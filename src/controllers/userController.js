const Joi = require("joi");
const jwt = require("jsonwebtoken");
const userValidation = require("../validations/userValidation");
const userRepository = require("../repositories/userRepository");
const uniqueGenerator = require("../utils/uniqueGenerator");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const twilio = require("twilio");
const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// Helper to normalize to E.164 (defaults to +91 if you pass 10 digits)
function toE164(mobile) {
  const d = String(mobile).replace(/[^\d]/g, "");
  if (d.startsWith("91") && d.length === 12) return `+${d}`;
  if (d.length === 10) return `+91${d}`;
  return d.startsWith("+") ? d : `+${d}`;
}

exports.login = async (req, res) => {
  const data = req.body;
  const { error } = userValidation.userSchema.validate(data);
  if (error)
    return res.json({
      status: false,
      code: 202,
      message: error.details[0].message,
    });

  const OTP = uniqueGenerator.generateUniqueOTP();

  try {
    const { mobile_no } = req.body;

    // Check if user exists
    const user = await userRepository.findUserByMobile(mobile_no);

    // Create a new Date object for the current date and time
    let OTPExpireTime = moment()
      .add(5, "minutes")
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss");

    if (!user) {
      const created_uuid = uniqueGenerator.generateUniqueCode();
      // Create new user
      await userRepository.createUser(created_uuid, mobile_no);
      const getNewUser = await userRepository.findUserByMobile(mobile_no);

      const { user_id, uuid } = getNewUser;
      // console.log("UUID ", uuid);
      // Check User Auth Token and OTP
      const existingOTP = await userRepository.findOTPByUserId(user_id, uuid);

      if (existingOTP) {
        // Update existing authentication record
        await userRepository.updateUserOTP(user_id, uuid, OTP, OTPExpireTime);
      } else {
        // Create new authentication record
        await userRepository.createUserOTP(user_id, uuid, OTP, OTPExpireTime);
      }

      const getMobile = getNewUser.mobile_no;
      const encodedOTP = encodeURIComponent(OTP);

      // Construct the URL with correct parameters
      const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${process.env.SMS_API_KEY}&route=dlt&sender_id=GLNOW&message=197543&variables_values=${encodedOTP}| 5 minutes&flash=0&numbers=${getMobile}`;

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
          console.log(url);
        });

      return res.json({
        status: true,
        code: 200,
        message: "New User registered, OTP has been sent successfully!",
        otp: OTP,
        user,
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
      // console.log(" UUID", uuid);
      // Check User Auth Token and OTP
      const existingOTP = await userRepository.findOTPByUserId(user_id, uuid);
      if (existingOTP) {
        // Update existing authentication record
        await userRepository.updateUserOTP(user_id, uuid, OTP, OTPExpireTime);
      } else {
        // Create new authentication record
        await userRepository.createUserOTP(user_id, uuid, OTP, OTPExpireTime);
      }

      //Send OTP with Axios Method
      const mobile_no = user.mobile_no;
      const encodedOTP = encodeURIComponent(OTP);
      // Construct the URL with correct parameters
      const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${process.env.SMS_API_KEY}&route=dlt&sender_id=GLNOW&message=197543&variables_values=${encodedOTP}| 5 minutes&flash=0&numbers=${mobile_no}`;
      console.log("API Key:", process.env.SMS_API_KEY);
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
        message: "User updated, OTP has been sent successfully!",
        otp: OTP,
        user,
      });
    }
  } catch (error) {
    // console.error(error);
    logger.logError(error);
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
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.likeContent(user_id, uuid, content_id);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message
    });
  } catch (error) {
    logger.logError('Error in likeContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to process like action'
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID and comment text are required'
      });
    }

    const newComment = await userRepository.addComment(user_id, uuid, content_id, comment);
    
    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.logError('Error in addComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to add comment'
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
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.getContentComments(content_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Comments retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentComments:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch comments'
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = req.user ? await userRepository.hasUserLiked(req.user.user_id, content_id) : false;
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked
      },
      message: 'Like count retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentLikes:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to get like count'
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const user_id = req.user.user_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(user_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Liked content retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getUserLikedContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch liked content'
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const user_id = req.user.user_id;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Comment ID is required'
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found'
      });
    }

    if (comment.user_id !== user_id) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'You are not authorized to delete this comment'
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, user_id);
    
    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found or already deleted'
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    logger.logError('Error in deleteComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to delete comment'
    });
  }
};

// OTP Verified
exports.otpVerified = async (req, res) => {
  try {
    const { mobile_no, otp } = req.body;

    // get corrent Date and Time Format as 'YYYY-MM-DD HH:MM:SS'
    let currentDateTime = moment()
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss");

    // Check if otp exists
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
      // Update existing authentication record
      await userRepository.updateUserAuth(user_id, auth_token);
    } else {
      // Create new authentication record
      await userRepository.createUserAuth(user_id, uuid, auth_token);
      // console.log(uuid);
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

// Like or unlike content
exports.likeContent = async (req, res) => {
  try {
    const { content_id } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.likeContent(user_id, uuid, content_id);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message
    });
  } catch (error) {
    logger.logError('Error in likeContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to process like action'
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID and comment text are required'
      });
    }

    const newComment = await userRepository.addComment(user_id, uuid, content_id, comment);
    
    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.logError('Error in addComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to add comment'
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
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.getContentComments(content_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Comments retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentComments:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch comments'
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = req.user ? await userRepository.hasUserLiked(req.user.user_id, content_id) : false;
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked
      },
      message: 'Like count retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentLikes:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to get like count'
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const user_id = req.user.user_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(user_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Liked content retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getUserLikedContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch liked content'
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const user_id = req.user.user_id;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Comment ID is required'
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found'
      });
    }

    if (comment.user_id !== user_id) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'You are not authorized to delete this comment'
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, user_id);
    
    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found or already deleted'
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    logger.logError('Error in deleteComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to delete comment'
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

// Like or unlike content
exports.likeContent = async (req, res) => {
  try {
    const { content_id } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.likeContent(user_id, uuid, content_id);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message
    });
  } catch (error) {
    logger.logError('Error in likeContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to process like action'
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID and comment text are required'
      });
    }

    const newComment = await userRepository.addComment(user_id, uuid, content_id, comment);
    
    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.logError('Error in addComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to add comment'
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
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.getContentComments(content_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Comments retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentComments:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch comments'
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = req.user ? await userRepository.hasUserLiked(req.user.user_id, content_id) : false;
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked
      },
      message: 'Like count retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentLikes:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to get like count'
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const user_id = req.user.user_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(user_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Liked content retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getUserLikedContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch liked content'
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const user_id = req.user.user_id;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Comment ID is required'
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found'
      });
    }

    if (comment.user_id !== user_id) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'You are not authorized to delete this comment'
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, user_id);
    
    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found or already deleted'
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    logger.logError('Error in deleteComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to delete comment'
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
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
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

// Like or unlike content
exports.likeContent = async (req, res) => {
  try {
    const { content_id } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.likeContent(user_id, uuid, content_id);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message
    });
  } catch (error) {
    logger.logError('Error in likeContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to process like action'
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID and comment text are required'
      });
    }

    const newComment = await userRepository.addComment(user_id, uuid, content_id, comment);
    
    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.logError('Error in addComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to add comment'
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
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.getContentComments(content_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Comments retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentComments:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch comments'
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = req.user ? await userRepository.hasUserLiked(req.user.user_id, content_id) : false;
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked
      },
      message: 'Like count retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentLikes:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to get like count'
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const user_id = req.user.user_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(user_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Liked content retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getUserLikedContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch liked content'
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const user_id = req.user.user_id;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Comment ID is required'
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found'
      });
    }

    if (comment.user_id !== user_id) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'You are not authorized to delete this comment'
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, user_id);
    
    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found or already deleted'
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    logger.logError('Error in deleteComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to delete comment'
    });
  }
};

exports.getUserWishlists = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const result = await userRepository.getUserWishlists(uuid);
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to fetch wishlist",
        error: result.error,
      });
    }
    return res.json({
      status: true,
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

// Like or unlike content
exports.likeContent = async (req, res) => {
  try {
    const { content_id } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.likeContent(user_id, uuid, content_id);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message
    });
  } catch (error) {
    logger.logError('Error in likeContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to process like action'
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID and comment text are required'
      });
    }

    const newComment = await userRepository.addComment(user_id, uuid, content_id, comment);
    
    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.logError('Error in addComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to add comment'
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
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.getContentComments(content_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Comments retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentComments:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch comments'
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = req.user ? await userRepository.hasUserLiked(req.user.user_id, content_id) : false;
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked
      },
      message: 'Like count retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentLikes:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to get like count'
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const user_id = req.user.user_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(user_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Liked content retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getUserLikedContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch liked content'
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const user_id = req.user.user_id;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Comment ID is required'
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found'
      });
    }

    if (comment.user_id !== user_id) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'You are not authorized to delete this comment'
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, user_id);
    
    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found or already deleted'
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    logger.logError('Error in deleteComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to delete comment'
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
      message: "Added to wishlist",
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

// Like or unlike content
exports.likeContent = async (req, res) => {
  try {
    const { content_id } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.likeContent(user_id, uuid, content_id);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: result.message
    });
  } catch (error) {
    logger.logError('Error in likeContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to process like action'
    });
  }
};

// Add a comment
exports.addComment = async (req, res) => {
  try {
    const { content_id, comment } = req.body;
    const user_id = req.user.user_id;
    const uuid = req.user.uuid;

    if (!content_id || !comment) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID and comment text are required'
      });
    }

    const newComment = await userRepository.addComment(user_id, uuid, content_id, comment);
    
    return res.status(201).json({
      status: true,
      code: 201,
      data: newComment,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.logError('Error in addComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to add comment'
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
        message: 'Content ID is required'
      });
    }

    const result = await userRepository.getContentComments(content_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Comments retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentComments:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch comments'
    });
  }
};

// Get like count for content
exports.getContentLikes = async (req, res) => {
  try {
    const { content_id } = req.params;

    if (!content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Content ID is required'
      });
    }

    const likeCount = await userRepository.getLikeCount(content_id);
    const hasLiked = req.user ? await userRepository.hasUserLiked(req.user.user_id, content_id) : false;
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: {
        like_count: likeCount,
        has_liked: hasLiked
      },
      message: 'Like count retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getContentLikes:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to get like count'
    });
  }
};

// Get user's liked content
exports.getUserLikedContent = async (req, res) => {
  try {
    const user_id = req.user.user_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await userRepository.getUserLikedContent(user_id, page, limit);
    
    return res.status(200).json({
      status: true,
      code: 200,
      data: result,
      message: 'Liked content retrieved successfully'
    });
  } catch (error) {
    logger.logError('Error in getUserLikedContent:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to fetch liked content'
    });
  }
};

// Delete a comment
exports.deleteComment = async (req, res) => {
  try {
    const { comment_id } = req.params;
    const user_id = req.user.user_id;

    if (!comment_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: 'Comment ID is required'
      });
    }

    // Verify the comment exists and belongs to the user
    const comment = await userRepository.getCommentById(comment_id);
    if (!comment) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found'
      });
    }

    if (comment.user_id !== user_id) {
      return res.status(403).json({
        status: false,
        code: 403,
        message: 'You are not authorized to delete this comment'
      });
    }

    const isDeleted = await userRepository.deleteComment(comment_id, user_id);
    
    if (!isDeleted) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: 'Comment not found or already deleted'
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: 'Comment deleted successfully'
    });
  } catch (error) {
    logger.logError('Error in deleteComment:', error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: 'Failed to delete comment'
    });
  }
};
