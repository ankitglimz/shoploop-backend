const { Sequelize, QueryTypes, Op, DataTypes } = require("sequelize");
const sequelize = require("../models/index");

// Models
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const Wishlist = require("../models/wishlists/wishlist");
const WishlistDetails = require("../models/wishlists/wishlist_details");
const WishlistShares = require("../models/wishlists/wishlist_shares");
const Viewers = require("../models/viewers/viewer");
const Creators = require("../models/creator/creators");
const Like = require("../models/likes/like");
const Comment = require("../models/comments/comment");
const Content = require("../models/content/content");
// const creatorRepository = require("./creatorRepository");
const Share = require("../models/shares/share");
const Orders = require("../models/orders/orders");
const UserSubscription = require("../models/subscription/subscription");
const WatchHistory = require("../models/watchHistory/watchHistory")(
  sequelize,
  DataTypes
);
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { uploadLocalFileMultipart } = require("../utils/s3Upload");
const fsPromises = require("fs/promises");
const { publicS3UrlProfile } = require("../utils/uploader");
// const viewerRepository = require("./viewerRepository");
// const creatorRepository = require("./creatorRepository");

function pickExtension(mimetype, originalName) {
  const extFromName = path.extname(originalName || "").replace(".", "");
  if (extFromName) return `.${extFromName}`;
  if (mimetype === "image/png") return ".png";
  if (mimetype === "image/webp") return ".webp";
  if (mimetype === "image/jpeg" || mimetype === "image/jpg") return ".jpg";
  return ".jpg";
}

async function cleanupTempFiles(...files) {
  for (const f of files.filter(Boolean)) {
    if (f.path) await fsPromises.unlink(f.path).catch(() => {});
  }
}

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

  async createGoogleUser({ uuid, firebase_uid, google_sub, email }) {
    const result = await Users.create({
      uuid,
      mobile_no: null,
      firebase_uid: firebase_uid || null,
      google_sub: google_sub || null,
      email: email || null,
      otp_verified: 1,
    });
    return result;
  }

  async createAppleUser({ uuid, apple_sub, email }) {
    const result = await Users.create({
      uuid,
      mobile_no: null,
      apple_sub: apple_sub || null,
      email: email || null,
      otp_verified: 1,
    });
    return result;
  }

  async getUserDetail(uuid) {
    const userRecord = await Users.findOne({
      where: {
        uuid: uuid,
      },
    });
    return userRecord ? userRecord.toJSON() : null;
  }

  async deleteUser(uuid) {
    const t = await sequelize.transaction();
    try {
      const user = await this.getUserDetail(uuid);
      if (!user) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "User not found.",
        };
      }

      // Soft delete the creator
      const affectedCount = await Users.destroy({
        where: {
          uuid: uuid,
        },
        transaction: t,
      });

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "User not found or already deleted.",
        };
      }

      // Soft delete the user
      // await userRepository.userSoftDelete(creator.mobile_no, uuid);

      await t.commit();
      return { ok: true, message: "User account deleted successfully." };
    } catch (error) {
      await t.rollback();
      console.error("Error deleting user:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to delete user account.",
        error: error.message,
      };
    }
  }

  async updateUser(uuid, isCreator, username, email) {
    let result;
    result = await Users.update(
      { is_creator: isCreator, username: username, email: email },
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

  async findUserByFirebaseUid(firebase_uid) {
    if (!firebase_uid) return null;
    return await Users.findOne({ where: { firebase_uid } });
  }

  async findUserByGoogleSub(google_sub) {
    if (!google_sub) return null;
    return await Users.findOne({ where: { google_sub } });
  }

  async findUserByAppleSub(apple_sub) {
    if (!apple_sub) return null;
    return await Users.findOne({ where: { apple_sub } });
  }

  async findUserByEmail(email) {
    if (!email) return null;
    return await Users.findOne({ where: { email } });
  }

  async findOtherUserWithGoogleSub(google_sub, exceptUuid) {
    if (!google_sub) return null;
    return await Users.findOne({
      where: {
        google_sub,
        uuid: { [Op.ne]: exceptUuid },
      },
    });
  }

  async findOtherUserWithAppleSub(apple_sub, exceptUuid) {
    if (!apple_sub) return null;
    return await Users.findOne({
      where: {
        apple_sub,
        uuid: { [Op.ne]: exceptUuid },
      },
    });
  }

  async findOtherUserWithFirebaseUid(firebase_uid, exceptUuid) {
    if (!firebase_uid) return null;
    return await Users.findOne({
      where: {
        firebase_uid,
        uuid: { [Op.ne]: exceptUuid },
      },
    });
  }

  async updateUserGoogleFields(uuid, { firebase_uid, google_sub, email }) {
    const data = {};
    if (firebase_uid !== undefined) data.firebase_uid = firebase_uid;
    if (google_sub !== undefined) data.google_sub = google_sub;
    if (email !== undefined) data.email = email;

    await Users.update(data, { where: { uuid } });
    return true;
  }

  async updateUserAppleFields(uuid, { apple_sub, email }) {
    const data = {};
    if (apple_sub !== undefined) data.apple_sub = apple_sub;
    if (email !== undefined) data.email = email;

    await Users.update(data, { where: { uuid } });
    return true;
  }

  async markUserVerifiedAndLogin(uuid) {
    await Users.update(
      {
        otp_verified: 1,
        updated_at: new Date(),
        login_count: sequelize.literal("login_count + 1"),
      },
      { where: { uuid } }
    );
    return true;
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
      {
        otp_verified: 1,
        updated_at: new Date(),
        login_count: sequelize.literal("login_count + 1"),
      },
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
    const update_user = await Users.destroy(
      // { is_deleted: 1, otp_verified: 0 },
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

  async getUserModelByUuid(uuid) {
    return await Users.findOne({ where: { uuid } });
  }

  async createWishlist(uuid, wishlist_name, content_id) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      if (content_id == null) {
        const wishlist = await Wishlist.create({
          uuid,
          user_id,
          wishlist_name,
        });
        return { ok: true, data: wishlist };
      }
      const wishlist = await sequelize.transaction(async (t) => {
        const wl = await Wishlist.create(
          { uuid, user_id, wishlist_name },
          { transaction: t }
        );

        await WishlistDetails.create(
          {
            uuid,
            user_id,
            wishlist_id: wl.wishlist_id,
            content_id,
          },
          { transaction: t }
        );

        return wl; // returned value becomes the tx result
      });

      return { ok: true, data: wishlist };
    } catch (error) {
      console.log(error);
      return {
        ok: false,
        code: 500,
        message: "Failed to create wishlist",
        error: error.message,
      };
    }
  }

  async createOrRotateWishlistShare(uuid, wishlist_id) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const wishlist = await Wishlist.findOne({
        where: { wishlist_id, user_id, is_deleted: 0 },
      });

      if (!wishlist) {
        return {
          ok: false,
          code: 404,
          message: "Wishlist not found",
        };
      }

      const share_token = crypto.randomBytes(24).toString("hex");

      const existing = await WishlistShares.findOne({
        where: { wishlist_id },
      });

      if (existing) {
        await existing.update({
          share_token,
          is_active: 1,
          created_by_uuid: uuid,
        });
      } else {
        await WishlistShares.create({
          wishlist_id,
          share_token,
          is_active: 1,
          created_by_uuid: uuid,
        });
      }

      const apiBase = process.env.API_BASE_URL;
      const share_url = apiBase
        ? `${apiBase}/api/open/wishlist/${share_token}`
        : `/api/open/wishlist/${share_token}`;

      return {
        ok: true,
        data: { wishlist_id, share_token, share_url },
      };
    } catch (error) {
      console.error("Error in createOrRotateWishlistShare:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to create wishlist share",
        error: error.message,
      };
    }
  }

  async getWishlistByShareToken(token) {
    try {
      const share = await WishlistShares.findOne({
        where: { share_token: token, is_active: 1 },
      });
      if (!share) {
        return {
          ok: false,
          code: 404,
          message: "Shared wishlist not found",
        };
      }

      const wishlist = await Wishlist.findOne({
        where: { wishlist_id: share.wishlist_id, is_deleted: 0 },
      });

      if (!wishlist) {
        return {
          ok: false,
          code: 404,
          message: "Wishlist not found",
        };
      }

      // Reuse existing list logic by querying wishlist items
      const query = `WITH rows AS (
        SELECT
          w.wishlist_id,
          w.wishlist_name,
          w.user_id,
          w.uuid,
          w.created_at,
          w.updated_at,
          CASE
            WHEN c.content_id IS NOT NULL THEN
              json_build_object(
                'content_id',            c.content_id,
                'title',                 c.title,
                'description',           c.description,
                'thumbnail',             c.thumbnail,
                'video',                 c.video,
                'teaser',                c.teaser,
                'creator_username',      cr.username,
                'creator_first_name',    cr.first_name,
                'creator_last_name',     cr.last_name,
                'creator_profile_image', cr.profile_image,
                'likes_count',          c.likes_count,
                'comment_count',        c.comment_count,
                'views_count',          c.views_count,
                'is_paid',              c.is_paid,
                'price',                p.price
              )
            ELSE NULL
          END AS item
        FROM wishlist w
        LEFT JOIN wishlist_details wd
          ON wd.wishlist_id = w.wishlist_id
        AND wd.is_deleted = 0
        LEFT JOIN content c
          ON c.content_id = wd.content_id
        AND c.is_deleted = 0
        LEFT JOIN price_lists p
          ON p.content_id = c.content_id
        LEFT JOIN creator cr
          ON cr.user_id = c.user_id
        AND cr.is_deleted = 0
        WHERE w.is_deleted = 0
          AND w.wishlist_id = :wishlist_id
      )
      SELECT
        wishlist_id,
        wishlist_name,
        user_id,
        uuid,
        created_at,
        updated_at,
        COUNT(*) FILTER (WHERE item IS NOT NULL) AS no_of_videos,
        COALESCE(json_agg(item) FILTER (WHERE item IS NOT NULL), '[]'::json) AS items
      FROM rows
      GROUP BY wishlist_id, wishlist_name, user_id, uuid, created_at, updated_at;`;

      const results = await sequelize.query(query, {
        replacements: { wishlist_id: wishlist.wishlist_id },
        type: sequelize.QueryTypes.SELECT,
      });

      return {
        ok: true,
        data: {
          share_token: token,
          wishlist: results?.[0] || null,
        },
      };
    } catch (error) {
      console.error("Error in getWishlistByShareToken:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch shared wishlist",
        error: error.message,
      };
    }
  }

  async addContentToSharedWishlist(uuid, token, content_id) {
    try {
      if (!uuid) {
        return {
          ok: false,
          code: 401,
          message: "uuid header missing",
        };
      }

      const { user_id } = await this.findUserByUUID(uuid);
      const share = await WishlistShares.findOne({
        where: { share_token: token, is_active: 1 },
      });

      if (!share) {
        return {
          ok: false,
          code: 404,
          message: "Shared wishlist not found",
        };
      }

      const wishlist = await Wishlist.findOne({
        where: { wishlist_id: share.wishlist_id, is_deleted: 0 },
      });
      if (!wishlist) {
        return { ok: false, code: 404, message: "Wishlist not found" };
      }

      // Ensure content exists
      const content = await Content.findOne({
        where: { content_id, is_deleted: 0 },
      });
      if (!content) {
        return { ok: false, code: 404, message: "Content not found" };
      }

      // Enforced by DB unique constraint (wishlist_id, content_id)
      const existing = await WishlistDetails.findOne({
        where: {
          wishlist_id: wishlist.wishlist_id,
          content_id,
          is_deleted: 0,
        },
      });
      if (existing) {
        return {
          ok: true,
          message: "Content already exists in wishlist.",
          data: existing,
        };
      }

      const result = await WishlistDetails.create({
        uuid,
        user_id,
        wishlist_id: wishlist.wishlist_id,
        content_id,
      });

      return {
        ok: true,
        message: "Content added to shared wishlist.",
        data: result,
      };
    } catch (error) {
      console.error("Error in addContentToSharedWishlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to add content to shared wishlist",
        error: error.message,
      };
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

  async getUserWishlists(uuid, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;

      const countQuery = `
      SELECT COUNT(*) as total
      FROM wishlist w
      WHERE w.is_deleted = 0 AND w.uuid = :uuid
      `;

      const query = `WITH rows AS (
      SELECT
        w.wishlist_id,
        w.wishlist_name,
        w.user_id,
        w.uuid,
        w.created_at,
        w.updated_at,
        -- build a per-row item (NULL if no content)
        CASE
          WHEN c.content_id IS NOT NULL THEN
            json_build_object(
              'content_id',            c.content_id,
              'title',                 c.title,
              'description',           c.description,
              'thumbnail',             c.thumbnail,
              'video',                 c.video,
              'teaser',                c.teaser,
              'creator_username',      cr.username,
              'creator_first_name',    cr.first_name,
              'creator_last_name',     cr.last_name,
              'creator_profile_image', cr.profile_image,
              'likes_count',          c.likes_count,
              'comment_count',        c.comment_count,
              'views_count',          c.views_count,
              'is_paid',              c.is_paid,
              'price',                p.price
            )
          ELSE NULL
        END AS item
      FROM wishlist w
      LEFT JOIN wishlist_details wd
        ON wd.wishlist_id = w.wishlist_id
      AND wd.is_deleted = 0
      LEFT JOIN content c
        ON c.content_id = wd.content_id
      AND c.is_deleted = 0
      LEFT JOIN price_lists p
        ON p.content_id = c.content_id
      LEFT JOIN creator cr
        ON cr.user_id = c.user_id
      AND cr.is_deleted = 0
      WHERE w.is_deleted = 0
        AND w.uuid = :uuid
    ),
    per_wishlist AS (
      SELECT
        wishlist_id,
        wishlist_name,
        user_id,
        uuid,
        created_at,
        updated_at,
        COUNT(*) FILTER (WHERE item IS NOT NULL) AS no_of_videos,
        COALESCE(
          json_agg(item) FILTER (WHERE item IS NOT NULL),
          '[]'::json
        ) AS items
      FROM rows
      GROUP BY wishlist_id, wishlist_name, user_id, uuid, created_at, updated_at
      ORDER BY created_at DESC
      LIMIT :limit OFFSET :offset
    )
    SELECT COALESCE(
      json_agg(
        json_build_object(
          'wishlist_id',   wishlist_id,
          'wishlist_name', wishlist_name,
          'user_id',       user_id,
          'uuid',          uuid,
          'created_at',    created_at,
          'updated_at',    updated_at,
          'no_of_videos',  no_of_videos,
          'items',         items
        )
        ORDER BY wishlist_id
      ),
      '[]'::json
    ) AS wishlists
    FROM per_wishlist;`;

      const countResult = await sequelize.query(countQuery, {
        replacements: { uuid },
        type: sequelize.QueryTypes.SELECT,
      });
      const total = parseInt(countResult[0]?.total) || 0;

      const results = await sequelize.query(query, {
        replacements: {
          uuid,
          limit: parseInt(limit),
          offset: parseInt(offset),
        },
        type: sequelize.QueryTypes.SELECT,
      });

      return {
        ok: true,
        message: "Wishlists Fetched",
        data: results,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / limit),
        },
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
      const checkWishlist = await Wishlist.findOne({
        where: {
          wishlist_id: wishlist_id,
          user_id: user_id,
          is_deleted: 0,
        },
      });
      if (checkWishlist) {
        const result = await WishlistDetails.create({
          uuid: uuid,
          user_id: user_id,
          wishlist_id: wishlist_id,
          content_id: content_id,
        });
        return {
          ok: true,
          data: result,
          message: "Content added to wishlist.",
        };
      } else {
        return { ok: true, code: 404, message: "Wishlist not found." };
      }
    } catch (error) {
      console.log(error);
    }
  }

  async updateWishlist(uuid, wishlist_id, new_name) {
    const t = await sequelize.transaction();
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const [affectedCount] = await Wishlist.update(
        { wishlist_name: new_name },
        {
          where: {
            wishlist_id: wishlist_id,
            user_id: user_id,
            is_deleted: 0,
          },
          transaction: t,
        }
      );

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message:
            "Wishlist not found or you do not have permission to update it.",
        };
      }

      const updatedWishlist = await Wishlist.findByPk(wishlist_id, {
        transaction: t,
      });
      await t.commit();

      return {
        ok: true,
        data: updatedWishlist,
      };
    } catch (error) {
      await t.rollback();
      console.error("Error updating wishlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to update wishlist",
        error: error.message,
      };
    }
  }

  async deleteWishlist(uuid, wishlist_id) {
    const t = await sequelize.transaction();
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const [affectedCount] = await Wishlist.update(
        { is_deleted: 1 },
        {
          where: {
            wishlist_id: wishlist_id,
            user_id: user_id,
            is_deleted: 0,
          },
          transaction: t,
        }
      );

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message:
            "Wishlist not found or you do not have permission to delete it.",
        };
      }

      await WishlistDetails.update(
        { is_deleted: 1 },
        {
          where: {
            wishlist_id: wishlist_id,
            user_id: user_id,
          },
          transaction: t,
        }
      );

      await t.commit();
      return { ok: true, message: "Wishlist deleted successfully." };
    } catch (error) {
      await t.rollback();
      console.error("Error deleting wishlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to delete wishlist",
        error: error.message,
      };
    }
  }

  // Like a content
  async likeContent(uuid, content_id) {
    const transaction = await sequelize.transaction();
    try {
      // Check if user has already liked the content
      const { user_id, username } = await this.findUserByUUID(uuid); // Get username for notification
      const existingLike = await Like.findOne({
        where: {
          user_id,
          content_id,
          is_deleted: 0,
        },
        transaction,
      });

      if (existingLike) {
        // Unlike if already liked
        await existingLike.update({ is_deleted: 1 }, { transaction });

        // Decrement likes_count in content table
        await Content.decrement("likes_count", {
          where: { content_id },
          transaction,
        });

        await transaction.commit();
        return { liked: false, message: "Content unliked successfully" };
      } else {
        // Like the content
        await Like.create(
          {
            user_id,
            uuid,
            content_id,
            is_deleted: 0,
          },
          { transaction }
        );

        // Increment likes_count in content table
        await Content.increment("likes_count", {
          where: { content_id },
          transaction,
        });

        // --- Notification Logic ---
        // 1. Get Content Details (to find creator)
        const content = await Content.findByPk(content_id, { transaction });
        if (content) {
          // 2. Get Creator's User UUID
          // Assuming content.user_id is the creator's user_id (based on typical schema)
          // Or if content has creator_id, we need to join with creator table.
          // Let's check how content is related. In getUserWishlists, it joins creator on cr.user_id = c.user_id.
          // So content.user_id should be the creator's user_id.

          const creatorUser = await Users.findByPk(content.user_id, {
            transaction,
          });

          if (creatorUser && creatorUser.uuid !== uuid) {
            // Don't notify self-likes
            // Send Notification (Fire and forget, don't block transaction)
            // We need to require the notification logic here or use a helper
            // Since we can't create new files, we'll inline a simple helper call or use the existing notificationController logic if accessible,
            // but controllers shouldn't be called from repos.
            // Best approach: Use the utils/pushService directly here.

            const {
              ensureEndpointArn,
              publishToEndpoint,
            } = require("../utils/pushService");
            const DeviceToken = require("../models/user/deviceToken");
            const NotificationPreference = require("../models/notifications/notificationPreference");

            // Async function to handle sending without awaiting
            (async () => {
              try {
                const creatorUuid = creatorUser.uuid;

                // Check Preferences
                const pref = await NotificationPreference.findOne({
                  where: { user_uuid: creatorUuid },
                });
                if (pref && !pref.push_enabled) return;

                // Get Tokens
                const tokens = await DeviceToken.findAll({
                  where: { user_uuid: creatorUuid, is_deleted: 0 },
                });
                if (!tokens.length) return;

                const title = "New Like!";
                const body = `${username || "Someone"} liked your video: ${
                  content.title
                }`;
                const data = { type: "like", content_id: String(content_id) };

                for (const t of tokens) {
                  if (!t.endpoint_arn) {
                    const ensured = await ensureEndpointArn({
                      platform: t.platform,
                      token: t.token,
                    });
                    if (ensured.ok) {
                      await t.update({ endpoint_arn: ensured.endpointArn });
                      t.endpoint_arn = ensured.endpointArn;
                    } else {
                      continue;
                    }
                  }
                  await publishToEndpoint(t.endpoint_arn, t.platform, {
                    title,
                    body,
                    data,
                  });
                }
              } catch (err) {
                console.error("Failed to send like notification:", err);
              }
            })();
          }
        }
        // --------------------------

        await transaction.commit();
        return { liked: true, message: "Content liked successfully" };
      }
    } catch (error) {
      await transaction.rollback();
      console.error("Error in likeContent:", error);
      throw new Error("Failed to like content");
    }
  }

  // Add a comment to content
  async addComment(uuid, content_id, commentText) {
    const transaction = await sequelize.transaction();
    try {
      const { user_id, username } = await this.findUserByUUID(uuid);

      // Create the comment
      const comment = await Comment.create(
        {
          user_id,
          uuid,
          content_id,
          comment: commentText,
          is_deleted: 0,
        },
        { transaction }
      );

      // Increment comment_count in content table
      await Content.increment("comment_count", {
        where: { content_id },
        transaction,
      });

      // --- Notification Logic ---
      const content = await Content.findByPk(content_id, { transaction });
      if (content) {
        const creatorUser = await Users.findByPk(content.user_id, {
          transaction,
        });

        if (creatorUser && creatorUser.uuid !== uuid) {
          const {
            ensureEndpointArn,
            publishToEndpoint,
          } = require("../utils/pushService");
          const DeviceToken = require("../models/user/deviceToken");
          const NotificationPreference = require("../models/notifications/notificationPreference");

          (async () => {
            try {
              const creatorUuid = creatorUser.uuid;

              const pref = await NotificationPreference.findOne({
                where: { user_uuid: creatorUuid },
              });
              if (pref && !pref.push_enabled) return;

              const tokens = await DeviceToken.findAll({
                where: { user_uuid: creatorUuid, is_deleted: 0 },
              });
              if (!tokens.length) return;

              const title = "New Comment!";
              const body = `${username || "Someone"} commented on: ${
                content.title
              }`;
              const data = {
                type: "comment",
                content_id: String(content_id),
                comment_id: String(comment.comment_id),
              };

              for (const t of tokens) {
                if (!t.endpoint_arn) {
                  const ensured = await ensureEndpointArn({
                    platform: t.platform,
                    token: t.token,
                  });
                  if (ensured.ok) {
                    await t.update({ endpoint_arn: ensured.endpointArn });
                    t.endpoint_arn = ensured.endpointArn;
                  } else {
                    continue;
                  }
                }
                await publishToEndpoint(t.endpoint_arn, t.platform, {
                  title,
                  body,
                  data,
                });
              }
            } catch (err) {
              console.error("Failed to send comment notification:", err);
            }
          })();
        }
      }
      // --------------------------

      await transaction.commit();
      return comment;
    } catch (error) {
      await transaction.rollback();
      console.error("Error in addComment:", error);
      throw new Error("Failed to add comment");
    }
  }

  // Get all comments for a content with user details using raw query
  async getContentComments(content_id, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;

      // Get total count of comments
      const countResult = await sequelize.query(
        `SELECT COUNT(*) as count FROM comments 
         WHERE content_id = :content_id AND is_deleted = 0`,
        {
          replacements: { content_id },
          type: QueryTypes.SELECT,
        }
      );

      const total = parseInt(countResult[0]?.count) || 0;

      // Get paginated comments with user details
      const comments = await sequelize.query(
        `SELECT 
        c.comment_id,
        c.content_id,
        c.comment,
        c.created_at,
        c.updated_at,
        u.user_id,
        CASE 
            WHEN u.is_creator = 1 THEN cr.username 
            ELSE vw.username 
        END AS username,
        CASE 
            WHEN u.is_creator = 1 THEN cr.profile_image
            ELSE vw.profile_image
        END AS profile_image
        FROM comments c
        LEFT JOIN public.user u 
            ON c.user_id = u.user_id
        LEFT JOIN creator cr 
            ON u.user_id = cr.user_id
        LEFT JOIN viewer vw 
            ON u.user_id = vw.user_id
        WHERE c.content_id = :content_id
          AND c.is_deleted = 0
        ORDER BY c.created_at DESC
        LIMIT :limit OFFSET :offset;
        `,
        {
          replacements: {
            content_id,
            limit: limit,
            offset: offset,
          },
          type: QueryTypes.SELECT,
        }
      );

      return {
        total,
        page,
        totalPages: Math.ceil(total / limit),
        comments: comments.map((comment) => ({
          comment_id: comment.comment_id,
          content_id: comment.content_id,
          comment: comment.comment,
          created_at: comment.created_at,
          updated_at: comment.updated_at,
          user: {
            user_id: comment.user_id,
            username: comment.username,
            profile_image: comment.profile_image,
          },
        })),
      };
    } catch (error) {
      console.error("Error in getContentComments:", error);
      throw new Error("Failed to fetch comments");
    }
  }

  // Get like count for content
  async getLikeCount(content_id) {
    try {
      // First try to get from content table for better performance
      const content = await Content.findOne({
        where: { content_id },
        attributes: ["likes_count"],
      });

      if (content) {
        return content.likes_count;
      }

      // Fallback to counting likes if content not found
      return await Like.count({
        where: {
          content_id,
          is_deleted: 0,
        },
      });
    } catch (error) {
      console.error("Error in getLikeCount:", error);
      throw new Error("Failed to get like count");
    }
  }

  // Check if user has liked a content
  async hasUserLiked(uuid, content_id) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      // Use findOne with attributes for better performance
      const like = await Like.findOne({
        where: {
          user_id,
          content_id,
          is_deleted: 0,
        },
        attributes: ["like_id"], // Only fetch the ID since that's all we need
      });
      return !!like;
    } catch (error) {
      console.error("Error in hasUserLiked:", error);
      throw new Error("Failed to check like status");
    }
  }

  // Get all content liked by a user using raw SQL
  async getUserLikedContent(uuid, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;
      const { user_id } = await this.findUserByUUID(uuid);

      // Get total count of liked content
      const countResult = await sequelize.query(
        `SELECT COUNT(*) as count 
         FROM likes l
         JOIN content c ON l.content_id = c.content_id
         WHERE l.user_id = :user_id 
           AND l.is_deleted = 0 
           AND c.is_deleted = 0`,
        {
          replacements: { user_id },
          type: QueryTypes.SELECT,
        }
      );

      const total = parseInt(countResult[0]?.count) || 0;

      // Get paginated liked content
      const likedContent = await sequelize.query(
        `SELECT 
           c.content_id, c.title, c.thumbnail, c.created_at,
           c.views_count, c.likes_count, c.comment_count
         FROM likes l
         JOIN content c ON l.content_id = c.content_id
         WHERE l.user_id = :user_id 
           AND l.is_deleted = 0 
           AND c.is_deleted = 0
         ORDER BY l.created_at DESC
         LIMIT :limit OFFSET :offset`,
        {
          replacements: {
            user_id,
            limit: limit,
            offset: offset,
          },
          type: QueryTypes.SELECT,
        }
      );

      return {
        total,
        page,
        totalPages: Math.ceil(total / limit),
        likedContent,
      };
    } catch (error) {
      console.error("Error in getUserLikedContent:", error);
      throw new Error("Failed to fetch liked content");
    }
  }

  // Delete a comment (soft delete)
  async deleteComment(comment_id, uuid) {
    console.log("Deleting comment_id:", comment_id, "for uuid:", uuid);
    const transaction = await sequelize.transaction();
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const comment = await Comment.findOne({
        where: {
          comment_id,
          user_id,
          is_deleted: 0,
        },
        transaction,
      });

      if (!comment) {
        throw new Error("Comment not found or already deleted");
      }

      // Update comment as deleted
      await comment.update({ is_deleted: 1 }, { transaction });

      // Decrement comment_count in content table
      await Content.decrement("comment_count", {
        where: { content_id: comment.content_id },
        transaction,
      });

      await transaction.commit();
      return { success: true, message: "Comment deleted successfully" };
    } catch (error) {
      await transaction.rollback();
      console.error("Error in deleteComment:", error);
      throw new Error("Failed to delete comment");
    }
  }

  // Watch History Methods

  // Add or update watch history
  async updateWatchHistory(
    userId,
    contentId,
    creator_id,
    durationWatched,
    totalDuration
  ) {
    console.log(userId, contentId, durationWatched, totalDuration);
    console.log(typeof WatchHistory.findOne);
    // const { creator_id } = await creatorRepository.getCreatorIdUsingContentId(
    //   contentId
    // );
    // console.log("Creator ID:", creator_id);
    const [watchHistory, created] = await WatchHistory.findOrCreate({
      where: {
        user_id: userId,
        content_id: contentId,
        creator_id: creator_id,
      },
      defaults: {
        duration_watched: durationWatched,
        total_duration_watched: durationWatched,
        total_duration: totalDuration,
        last_watched_at: new Date(),
      },
    });

    const total_duration_watched =
      (watchHistory.total_duration_watched ?? 0) + durationWatched;
    // totalDuration = watchHistory.total_duration + totalDuration;
    if (created) {
      // Increment views count
      await Content.increment("views_count", {
        where: { content_id: contentId },
      });
    } else {
      // Update existing record
      await Content.increment("views_count", {
        where: { content_id: contentId },
      });
      watchHistory.duration_watched = Math.max(
        durationWatched,
        watchHistory.duration_watched
      );
      watchHistory.total_duration_watched = total_duration_watched;
      watchHistory.total_duration = totalDuration; // Update in case it changed
      watchHistory.last_watched_at = new Date();
      await watchHistory.save();
    }

    return watchHistory;
  }

  // Get user's watch history (most recent first)
  async getUserWatchHistory(userId, page = 1, limit = 10) {
    const offset = (page - 1) * limit;

    const [results, metadata] = await sequelize.query(
      `
      SELECT wh.*, c.content_id, c.title, c.thumbnail, c.video, c.teaser, c.created_at
      FROM watch_history wh
      JOIN content c ON wh.content_id = c.content_id
      WHERE wh.user_id = :userId AND c.is_deleted = 0
      ORDER BY wh.last_watched_at DESC
      LIMIT :limit OFFSET :offset
      `,
      {
        replacements: { userId, limit: parseInt(limit), offset },
      }
    );
    return results;
  }

  // Get continue watching (in-progress) content
  async getContinueWatching(userId, limit = 10) {
    const [rows] = await sequelize.query(
      `
  SELECT 
    wh.*,
    c.content_id AS "content.content_id",
    c.title       AS "content.title",
    c.thumbnail   AS "content.thumbnail",
    c.video      AS "content.video",
    c.teaser      AS "content.teaser",
    c.created_at  AS "content.created_at",
    c.is_paid    AS "is_paid",
    p.price       AS "price"
  FROM watch_history wh
  JOIN content c 
    ON c.content_id = wh.content_id
   AND c.is_deleted = 0
  LEFT JOIN price_lists p
    ON p.content_id = c.content_id
  WHERE wh.user_id = :userId
    AND wh.is_completed = false
    AND wh.duration_watched > 0
  ORDER BY wh.last_watched_at DESC
  LIMIT :limit
`,
      {
        replacements: { userId, limit: parseInt(limit, 10) },
      }
    );
    return rows;
  }

  // Get watch history for a specific content
  async getUserContentWatchHistory(userId, contentId) {
    return await WatchHistory.findOne({
      where: {
        user_id: userId,
        content_id: contentId,
      },
      include: [
        {
          association: "content",
          attributes: ["content_id", "title", "duration"],
        },
      ],
    });
  }

  // Clear watch history for a user (single item or all)
  async clearWatchHistory(userId, historyId = null) {
    const where = { user_id: userId };
    if (historyId) {
      where.history_id = historyId;
    }

    return await WatchHistory.destroy({ where });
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

  // User Interactionwith Content
  async isContentInUserWishlist(uuid, content_id) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      // Use findOne with attributes for better performance
      const wishlist = await WishlistDetails.findOne({
        where: {
          user_id,
          content_id,
          is_deleted: 0,
        },
        attributes: ["wishlist_id"], // Only fetch the ID since that's all we need
      });
      return !!wishlist;
    } catch (error) {
      console.error("Error in isContentInUserWishlist:", error);
      throw new Error("Failed to check isContentInUserWishlist");
    }
  }

  async removeContentsFromWishlist(uuid, wishlist_id, contentIds) {
    try {
      // const { user_id } = await this.findUserByUUID(uuid);
      const result = await WishlistDetails.destroy({
        where: {
          uuid: uuid,
          wishlist_id,
          content_id: { [Op.in]: contentIds },
          is_deleted: 0,
        },
      });
      return {
        ok: true,
        message: "Contents removed from wishlist successfully.",
        data: result,
      };
    } catch (error) {
      console.error("Error in removeContentsFromWishlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to remove contents from wishlist",
        error: error.message,
      };
    }
  }

  async getSaveCount(content_id) {
    try {
      const count = await WishlistDetails.count({
        where: {
          content_id,
          is_deleted: 0,
        },
      });
      return count;
    } catch (error) {
      console.error("Error in getSaveCount:", error);
      throw new Error("Failed to get save count");
    }
  }

  async addShare(id, uuid, type) {
    try {
      const { user_id } = await this.findUserByUUID(uuid);
      const shareData = {
        user_id,
        uuid,
      };

      if (type === "content") {
        shareData.content_id = id;
      } else if (type === "creator") {
        shareData.creator_id = id;
      } else if (type === "wishlist") {
        shareData.wishlist_id = id;
      } else if (type === "playlist") {
        shareData.playlist_id = id;
      } else if (type === "reel") {
        shareData.teaser_id = id;
      } else {
        throw new Error("Invalid share type");
      }

      const result = await Share.create(shareData);
      return {
        ok: true,
        message: `${type} share recorded successfully.`,
        data: result,
      };
    } catch (error) {
      console.error("Error in addShare:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to record share",
        error: error.message,
      };
    }
  }

  async getShareCount(content_id) {
    try {
      const count = await Share.count({
        where: {
          content_id,
        },
      });
      return count;
    } catch (error) {
      console.error("Error in getShareCount:", error);
      throw new Error("Failed to get share count");
    }
  }

  async getUserPurchasedContent(uuid, content_id, playlist_id) {
    try {
      const result = await UserSubscription.findAll({
        where: {
          uuid,
          content_id,
          playlist_id,
          subscription_till: {
            [Op.gte]: new Date(), // check if subscription is still valid
          },
        },
      });

      const query = `SELECT 
        us.uuid,
        COUNT(us.content_id) AS video_count,
        JSON_AGG(
            JSON_BUILD_OBJECT(
                'subscription_id', us.subscription_id,
                'user_id', us.user_id,
                'content_id', us.content_id,
                'title', c.title,
                'description', c.description,
                'teaser', c.teaser,
                'thumbnail', c.thumbnail,
                'video', c.video,
                'views_count', c.views_count,
                'likes_count', c.likes_count,
                'comment_count', c.comment_count,
                'playlist_id', c.playlist_id,
                'subscription_on', us.subscription_on,
                'subscription_till', us.subscription_till,
                'is_paid', c.is_paid,
                'price', p.price
                )
            ) AS subscriptions
        FROM user_subscription us
        LEFT JOIN content c 
            ON c.content_id = us.content_id
        LEFT JOIN price_lists p
            ON p.content_id = c.content_id
        WHERE us.subscription_till >= NOW() and c.is_deleted = 0 and us.uuid = :uuid
        GROUP BY us.uuid;
        `;

      const subscriptions = await sequelize.query(query, {
        replacements: { uuid },
        type: QueryTypes.SELECT,
      });

      console.log(result);
      if (result.length > 0) {
        return {
          purchased: true,
          data: subscriptions.length > 0 ? subscriptions : [],
        };
      } else {
        return {
          purchased: false,
          data: subscriptions.length > 0 ? subscriptions : [],
        };
      }
    } catch (error) {
      console.error("Error fetching purchased content:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch purchased content",
        error: error.message,
      };
    }
  }

  async updateProfilePicture(uuid, profileFile) {
    const { is_creator } = await this.findUserByUUID(uuid);
    const t = await sequelize.transaction();
    try {
      let profile_image_url = null;
      if (profileFile && profileFile.size > 0) {
        const ext = pickExtension(
          profileFile.mimetype,
          profileFile.originalname
        );
        const key = `profile/${uuid}${ext}`;
        await uploadLocalFileMultipart({
          bucket: process.env.AWS_S3_BUCKET,
          key: key,
          localPath: profileFile.path, // ⬅️ from multer.diskStorage
          contentType: profileFile.mimetype,
          metadata: {
            "owner-id": uuid,
          },
          partSize: 5 * 1024 * 1024,
          concurrency: 1, // or 2 on bigger instances
        });
        profile_image_url = publicS3UrlProfile(key);
      }

      if (!profile_image_url) {
        await t.rollback();
        return {
          ok: false,
          code: 400,
          message: "No valid profile image provided.",
        };
      }
      // console.log(is_creator);
      if (is_creator === 0) {
        const [affectedCount] = await Viewers.update(
          { profile_image: profile_image_url },
          {
            where: {
              uuid: uuid,
              is_deleted: 0,
            },
            transaction: t,
          }
        );
        if (affectedCount === 0) {
          await t.rollback();
          return {
            ok: false,
            code: 404,
            message: "Viewer not found.",
          };
        }
        // const updated = await viewerRepository.getViewerDetail(uuid);
        await t.commit();
        return {
          ok: true,
          message: "Profile picture updated successfully.",
        };
      } else {
        const [affectedCount] = await Creators.update(
          { profile_image: profile_image_url },
          {
            where: {
              uuid: uuid,
              is_deleted: 0,
            },
            transaction: t,
          }
        );
        if (affectedCount === 0) {
          await t.rollback();
          return {
            ok: false,
            code: 404,
            message: "Creator not found.",
          };
        }
        // const updated = await creatorRepository.getCreatorDetail(uuid);
        await t.commit();
        return {
          ok: true,
          message: "Profile picture updated successfully.",
        };
      }
    } catch (error) {
      await t.rollback();
      // console.error("Error updating profile picture:", error);
      console.error("Error updating profile picture:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to update profile picture",
        error: error.message,
      };
    }
  }

  async updateUserActivity(uuid, duration) {
    try {
      const result = await Users.increment(
        { total_spent_time: duration },
        { where: { uuid: uuid } }
      );
      return result;
    } catch (error) {
      console.error("Error updating user activity:", error);
      throw error;
    }
  }
}

module.exports = new userRepository();
