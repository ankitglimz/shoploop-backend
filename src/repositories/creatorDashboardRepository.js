const sequelize = require("../models/index");
const { Sequelize, QueryTypes, Op, DataTypes } = require("sequelize");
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
const { uploadLocalFileMultipart } = require("../utils/s3Upload");
const fsPromises = require("fs/promises");
const { publicS3UrlProfile } = require("../utils/uploader");

class creatorDashboardRepository {
  async getCreatorDashboardData(uuid) {
    try {
      const { creator_id } = await Creators.findOne({ where: { uuid } });
      const query = `WITH content_earnings AS (
  SELECT
    c.creator_id,
    c.content_id,
    c.title,
    COUNT(o.order_id) AS orders_count,
    COALESCE(COUNT(o.order_id) * MAX(p.price), 0) AS content_earning
  FROM content c
  LEFT JOIN orders o 
    ON o.content_id = c.content_id
    AND o.status = 'successful'
    AND DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE)
  LEFT JOIN price_lists p 
    ON p.content_id = c.content_id
  WHERE c.creator_id = :creator_id
  GROUP BY c.creator_id, c.content_id, c.title
),

watch_stats AS (
  SELECT
    c.creator_id,
    c.content_id,
    SUM(wh.total_duration_watched) AS total_watch_seconds
  FROM content c
  JOIN watch_history wh ON c.content_id = wh.content_id
  WHERE c.creator_id = :creator_id
    AND c.is_deleted = 0
  GROUP BY c.creator_id, c.content_id
)

SELECT 
  cr.creator_id,
  cr.username,
  TRIM(CONCAT_WS(' ', cr.first_name, cr.last_name)) AS creator_name,
  cr.profile_image,

  /* JSON ARRAY OF ALL VIDEOS */
  COALESCE(
    json_agg(
      json_build_object(
        'content_id',      c.content_id,
        'title',           c.title,
        'description',     c.description,
        'thumbnail',       c.thumbnail,
        'teaser',          c.teaser,
        'video',           c.video,
        'is_paid',         c.is_paid,
        'price',           p.price,
        'playlist_id',     c.playlist_id,
        'views_count',     c.views_count,
        'likes_count',     c.likes_count,
        'share_count',     c.share_count,
        'comment_count',   c.comment_count,
        'save_count',      COALESCE(wd.save_count, 0),
        'orders',          COALESCE(ce.orders_count, 0),
        'earning',         COALESCE(ce.content_earning, 0),
        'watch_seconds',   COALESCE(ws.total_watch_seconds, 0),
        'created_at',      c.created_at
      )
      ORDER BY c.created_at DESC
    ) FILTER (WHERE c.content_id IS NOT NULL),
    '[]'::json
  ) AS videos,

  /* TOTAL VIDEOS */
  COUNT(c.content_id) FILTER (WHERE c.content_id IS NOT NULL) AS total_videos,

  /* TOTAL SAVES */
  COALESCE(SUM(wd.save_count), 0) AS total_save_count,

  /* TOTAL EARNING */
  COALESCE(SUM(ce.content_earning), 0) AS total_earning,

  /* TOTAL WATCH HOURS (IN SECONDS) */
  COALESCE(SUM(ws.total_watch_seconds), 0) AS total_watch_seconds,

  /* TOTAL VIEWS / COMMENTS / SHARES */
  COALESCE(SUM(c.views_count), 0)    AS total_views,
  COALESCE(SUM(c.comment_count), 0)  AS total_comments,
  COALESCE(SUM(c.share_count), 0)    AS total_shares,

  /* PLAYLISTS */
  COALESCE(
    (
      SELECT json_agg(
               json_build_object(
                 'playlist_id',    pl.playlist_id,
                 'playlist_title', pl.playlist_title,
                 'bundle_price',   pl.bundle_price,
                 'video_count',    COALESCE(pd.video_count, 0)
               )
               ORDER BY pl.created_at DESC
             )
      FROM playlist pl
      LEFT JOIN (
        SELECT 
          playlist_id,
          COUNT(*) AS video_count
        FROM playlist_details
        WHERE is_deleted = 0
        GROUP BY playlist_id
      ) pd ON pd.playlist_id = pl.playlist_id
      WHERE pl.creator_id = cr.creator_id
        AND pl.is_deleted = 0
    ),
    '[]'::json
  ) AS playlists,

  /* TOTAL PLAYLISTS */
  COALESCE(
    (
      SELECT COUNT(DISTINCT pl2.playlist_id)
      FROM playlist pl2
      WHERE pl2.creator_id = cr.creator_id
        AND pl2.is_deleted = 0
    ),
    0
  ) AS total_playlists

FROM creator cr

LEFT JOIN content c 
  ON c.creator_id = cr.creator_id
  AND c.is_deleted = 0
LEFT JOIN price_lists p
  ON p.content_id = c.content_id
/* SAVE COUNTS */
LEFT JOIN (
  SELECT 
    content_id,
    COUNT(*) AS save_count
  FROM wishlist_details
  GROUP BY content_id
) wd ON wd.content_id = c.content_id

/* EARNINGS */
LEFT JOIN content_earnings ce
  ON ce.creator_id = cr.creator_id
  AND ce.content_id = c.content_id

/* WATCH HOURS */
LEFT JOIN watch_stats ws
  ON ws.creator_id = cr.creator_id
  AND ws.content_id = c.content_id

WHERE cr.creator_id = :creator_id

GROUP BY 
  cr.creator_id, cr.username, cr.first_name, cr.last_name, cr.profile_image;

`;
      const replacements = { creator_id };
      const results = await sequelize.query(query, { replacements });
      return results;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = new creatorDashboardRepository();
