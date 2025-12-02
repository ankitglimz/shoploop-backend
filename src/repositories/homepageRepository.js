const { Sequelize, QueryTypes, Op, DataTypes } = require("sequelize");
const sequelize = require("../models/index");

// Models
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const Wishlist = require("../models/wishlists/wishlist");
const WishlistDetails = require("../models/wishlists/wishlist_details");
const Viewers = require("../models/viewers/viewer");
const Creators = require("../models/creator/creators");
const Like = require("../models/likes/like");
const Comment = require("../models/comments/comment");
const Content = require("../models/content/content");
const Share = require("../models/shares/share");
const Orders = require("../models/orders/orders");
const UserSubscription = require("../models/subscription/subscription");
const WatchHistory = require("../models/watchHistory/watchHistory")(
  sequelize,
  DataTypes
);
const fs = require("fs");
const path = require("path");
const { uploadLocalFileMultipart } = require("../utils/s3Upload");
const fsPromises = require("fs/promises");
const { publicS3UrlProfile } = require("../utils/uploader");

class homepageRepository {
  async getHomepageData(content_id) {
    const query = `SELECT 
                    c.content_id,
                    c.creator_id,
                    cr.username,
                    CONCAT(cr.first_name, ' ', cr.last_name) AS full_name,
                    cr.profile_image, 
                    c.title,
                    c.description,
                    c.thumbnail,
                    c.teaser,
                    c.video,
                    c.age_restriction,
                    c.is_paid,
                    c.views_count,
                    c.likes_count,
                    c.share_count,
                    c.comment_count,
                    COALESCE(w.save_count, 0) AS save_count,
                    p.price,
                    COALESCE(cm.comments, '[]'::json) AS comments
                    FROM content c
                    LEFT JOIN creator cr 
                    ON cr.creator_id = c.creator_id
                    LEFT JOIN price_lists p 
                    ON p.content_id = c.content_id
                    LEFT JOIN (
                    SELECT 
                        content_id, 
                        COUNT(*) AS save_count
                    FROM wishlist_details
                    WHERE wishlist_details.is_deleted = 0
                    GROUP BY content_id
                    ) w 
                    ON w.content_id = c.content_id
                    LEFT JOIN (
                    SELECT
                        cmt.content_id,
                        JSON_AGG(
                        JSON_BUILD_OBJECT(
                            'comment',     cmt.comment
                        )
                        ORDER BY cmt.created_at DESC
                        ) AS comments
                    FROM comments cmt
                    WHERE cmt.is_deleted = 0
                    GROUP BY cmt.content_id
                    ) cm
                    ON cm.content_id = c.content_id
                    WHERE c.is_deleted = 0 and c.content_id = :content_id`;
    try {
      const homepageData = await sequelize.query(query, {
        type: QueryTypes.SELECT,
        replacements: { content_id: content_id },
      });
      return homepageData;
    } catch (error) {
      console.error("Error fetching homepage data:", error);
      throw error;
    }
  }
}

module.exports = new homepageRepository();
