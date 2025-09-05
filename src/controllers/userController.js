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
