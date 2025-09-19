const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const Wishlist = require("../models/wishlists/wishlist");
const WishlistDetails = require("../models/wishlists/wishlist_details");
const sequelize = require("../models/index");
const { Sequelize, QueryTypes, Op } = require("sequelize");
const Like = require("../models/likes/like");
const Comment = require("../models/comments/comment");
const Content = require("../models/content/content");

class userRepository {
  // Register a new user
  async createUser(uuid, mobile, isCreator) {
    try {
      const result = await Users.create({
        uuid: uuid,
        mobile_no: mobile,
        created_by: uuid,
        updated_by: uuid,
      });
      return result;
    } catch (error) {
      console.log(error);
    }
  }

  async updateUser(uuid, isCreator) {
    let result;
    result = await Users.update(
      { is_creator: isCreator },
      { where: { uuid: uuid, is_deleted: 0, otp_verified: 1 } }
    );
    return result;
  }

  // Update user auth
  async updateUserAuth(user_id, token) {
    let result;
    result = await UserAuth.update(
      { auth_token: token, status: 1 },
      { where: { user_id: user_id } }
    );
    return result;
  }

  // Create user auth
  async createUserAuth(user_id, uuid, token) {
    const result = await UserAuth.create({
      user_id: user_id,
      uuid: uuid,
      auth_token: token,
    });
    return result;
  }

  // Create user OTP
  async updateUserOTP(user_id, uuid, OTP, OTPExpireTime) {
    const result = await UserOTP.update(
      {
        otp_code: OTP,
        expires_at: OTPExpireTime,
      },
      {
        where: {
          user_id: user_id,
          uuid: uuid,
        },
      }
    );
    return result;
  }

  // Create user OTP
  async createUserOTP(user_id, uuid, OTP, OTPExpireTime, token) {
    const result = await UserOTP.create({
      user_id: user_id,
      uuid: uuid,
      otp_code: OTP,
      expires_at: OTPExpireTime,
      auth_token: token,
    });
    return result;
  }

  // Find a user by mobile
  async findUserByMobile(mobile_no) {
    try {
      // 2) Query
      const user = await Users.findOne({
        where: { mobile_no },
        // attributes: ["user_id", "uuid", "mobile_no", "is_creator"], // optional: limit fields
        // raw: true, // optional: return plain object
      });

      // 3) Return not found distinctly if you want
      return user;
    } catch (err) {
      return { ok: false, error: sanitizeError(err) };
    }
  }

  // Find a user by Auth Token
  async findAuthByUserId(user_id) {
    const authRecord = await UserAuth.findOne({
      where: {
        user_id: user_id,
      },
    });

    return authRecord ? authRecord.toJSON() : null;
  }

  // Find a user by OTP
  async findOTPByUserId(user_id, uuid) {
    const otpRecord = await UserOTP.findOne({
      where: {
        user_id: user_id,
        uuid: uuid,
      },
    });
    return otpRecord ? otpRecord.toJSON() : null;
  }

  // Check user by Auth Token
  async tokenCheck(authToken) {
    const userAuth = await UserAuth.findOne({
      where: {
        auth_token: authToken,
      },
    });
    return userAuth ? userAuth.toJSON() : null;
  }

  // Find a user by OTP
  async validUserByOTP(mobile_no, otp) {
    const user = await Users.findOne({
      where: { mobile_no },
    });

    if (!user) {
      return null;
    }

    const userId = user.user_id;
    const userCode = user.uuid;

    // Find OTP for the user
    const userOtp = await UserOTP.findOne({
      where: {
        user_id: userId,
        uuid: userCode,
        otp_code: otp,
      },
    });
    return userOtp ? userOtp.toJSON() : null;
  }

  // Verified a OTP by Mobile
  async verifiedUserByOTP(mobile_no, otp, currentDateTime) {
    const [update] = await Users.update(
      { otp_verified: 1, updated_at: new Date() },
      {
        where: { mobile_no },
      }
    );

    if (update) {
      // Find the user by mobile
      const user = await Users.findOne({
        where: { mobile_no },
      });

      // Check if user exists
      if (!user) {
        return null;
      }

      const userId = user.user_id;
      const userCode = user.uuid;

      const userOtp = await UserOTP.findOne({
        where: {
          user_id: userId,
          uuid: userCode,
          otp_code: otp,
          expires_at: { [Op.gt]: currentDateTime },
        },
      });

      return userOtp ? userOtp.toJSON() : null;
    }
  }

  // User Logout Token Delete
  async tokenDelete(mobile_no, authToken, uuid) {
    const rows = await UserAuth.destroy({
      where: {
        auth_token: authToken,
        uuid: uuid,
      },
    });

    if (rows) {
      const update = await Users.update(
        { otp_verified: 0 },
        { where: { mobile_no: mobile_no } }
      );
      return update;
    }
  }

  // User Soft Delete
  async userSoftDelete(mobile_no, uuid) {
    const update_user = await Users.update(
      { is_deleted: 1, otp_verified: 0 },
      { where: { mobile_no: mobile_no, uuid: uuid } }
    );
    return update_user;
  }

  async findUserByUUID(uuid) {
    const userRecord = await Users.findOne({
      where: {
        uuid: uuid,
      },
    });

    return userRecord ? userRecord.toJSON() : null;
  }

  async createWishlist(uuid, wishlist_name, content_id) {
    const t = await sequelize.transaction();
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const wishlist = await Wishlist.create(
        {
          uuid: uuid,
          user_id: user_id,
          wishlist_name: wishlist_name,
        },
        { transaction: t }
      );

      await WishlistDetails.create(
        {
          uuid: uuid,
          user_id: user_id,
          wishlist_id: wishlist.wishlist_id,
          content_id: content_id,
        },
        { transaction: t }
      );

      await t.commit();
      return { ok: true, data: wishlist };
    } catch (error) {
      await t.rollback();
      console.log(error);
    }
  }

  async getUniqueWishlistName(uuid, wishlist_name) {
    try {
      const result = await Wishlist.findOne({
        where: {
          uuid: uuid,
          wishlist_name: wishlist_name,
          is_deleted: 0,
        },
      });
      return result ? result.toJSON() : null;
    } catch (error) {
      console.log(error);
    }
  }

  async getUserWishlists(uuid) {
    try {
      const query = `Select w.wishlist_id, w.wishlist_name,
    w.user_id, w.uuid,
    wd.content_id, c.title,
    c.description, c.thumbnail,
    c.video, c.teaser,
    cr.username as creator_username, cr.first_name as creator_first_name, cr.last_name as creator_last_name, cr.profile_image as creator_profile_image,
    w.created_at, w.updated_at
    from wishlist w
    LEFT JOIN wishlist_details wd ON wd.wishlist_id=w.wishlist_id
    LEFT JOIN content c ON c.content_id=wd.content_id
    LEFT JOIN creator cr ON cr.user_id=c.user_id
    where w.is_deleted=0 and wd.is_deleted=0 
    and w.uuid = :uuid`;
      const results = await sequelize.query(query, {
        replacements: { uuid },
        type: sequelize.QueryTypes.SELECT,
      });
      if (!results || results.length === 0) {
        return {
          ok: true,
          message: "No wishlist found",
          data: [],
        };
      }
      return {
        ok: true,
        message: "Wishlists Fetched",
        data: results,
      };
    } catch (error) {
      console.error("Error fetching wishlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch wishlist",
        error: error.message,
      };
    }
  }

  async addContentToWishlist(uuid, wishlist_id, content_id) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const result = await WishlistDetails.create({
        uuid: uuid,
        user_id: user_id,
        wishlist_id: wishlist_id,
        content_id: content_id,
      });
      return { ok: true, data: result };
    } catch (error) {
      console.log(error);
    }
  }

  // Like a content
  async likeContent(uuid, content_id) {
    try {
      // Check if user has already liked the content
      const { user_id } = await this.findUserByUUID(uuid);
      const existingLike = await Like.findOne({
        where: {
          user_id,
          content_id,
          is_deleted: 0,
        },
      });

      if (existingLike) {
        // Unlike if already liked
        await existingLike.update({ is_deleted: 1 });
        return { liked: false, message: "Content unliked successfully" };
      } else {
        // Like the content
        await Like.create({
          user_id,
          uuid,
          content_id,
          is_deleted: 0,
        });
        return { liked: true, message: "Content liked successfully" };
      }
    } catch (error) {
      console.error("Error in likeContent:", error);
      throw new Error("Failed to like content");
    }
  }

  // Add a comment to content
  async addComment(uuid, content_id, commentText) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const comment = await Comment.create({
        user_id,
        uuid,
        content_id,
        comment: commentText,
        is_deleted: 0,
      });
      return comment;
    } catch (error) {
      console.error("Error in addComment:", error);
      throw new Error("Failed to add comment");
    }
  }

  // Get all comments for a content
  async getContentComments(content_id, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;

      const { count, rows } = await Comment.findAndCountAll({
        where: {
          content_id,
          is_deleted: 0,
        },
        include: [
          {
            model: Users,
            attributes: ["user_id", "username", "profile_picture"],
            as: "user",
          },
        ],
        order: [["created_at", "DESC"]],
        offset,
        limit,
      });

      return {
        total: count,
        page,
        totalPages: Math.ceil(count / limit),
        comments: rows,
      };
    } catch (error) {
      console.error("Error in getContentComments:", error);
      throw new Error("Failed to fetch comments");
    }
  }

  // Get like count for content
  async getLikeCount(content_id) {
    try {
      const count = await Like.count({
        where: {
          content_id,
          is_deleted: 0,
        },
      });
      return count;
    } catch (error) {
      console.error("Error in getLikeCount:", error);
      throw new Error("Failed to get like count");
    }
  }

  // Check if user has liked a content
  async hasUserLiked(uuid, content_id) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const like = await Like.findOne({
        where: {
          user_id,
          content_id,
          is_deleted: 0,
        },
      });
      return !!like;
    } catch (error) {
      console.error("Error in hasUserLiked:", error);
      throw new Error("Failed to check like status");
    }
  }

  // Get all content liked by a user
  async getUserLikedContent(uuid, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;
      const { user_id } = await this.findUserByUUID(uuid);
      const { count, rows } = await Like.findAndCountAll({
        where: {
          user_id,
          is_deleted: 0,
        },
        include: [
          {
            model: Content,
            attributes: ["content_id", "title", "thumbnail", "created_at"],
            where: { is_deleted: 0 },
            required: true,
          },
        ],
        order: [["created_at", "DESC"]],
        offset,
        limit,
      });

      return {
        total: count,
        page,
        totalPages: Math.ceil(count / limit),
        likedContent: rows.map((like) => like.content),
      };
    } catch (error) {
      console.error("Error in getUserLikedContent:", error);
      throw new Error("Failed to fetch liked content");
    }
  }

  // Delete a comment (soft delete)
  async deleteComment(comment_id, user_id) {
    try {
      const result = await Comment.update(
        { is_deleted: 1 },
        {
          where: {
            comment_id,
            user_id,
          },
        }
      );
      return result[0] > 0;
    } catch (error) {
      console.error("Error in deleteComment:", error);
      throw new Error("Failed to delete comment");
    }
  }

  // Get comment by ID
  async getCommentById(comment_id) {
    try {
      return await Comment.findOne({
        where: {
          comment_id,
          is_deleted: 0,
        },
      });
    } catch (error) {
      console.error("Error in getCommentById:", error);
      throw new Error("Failed to fetch comment");
    }
  }
}

module.exports = new userRepository();
