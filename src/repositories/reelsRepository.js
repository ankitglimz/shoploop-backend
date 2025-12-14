// src/repositories/reelsRepository.js
require("dotenv").config();
const sequelize = require("../models/index");
const Content = require("../models/content/content");
const Creator = require("../models/creator/creators");
const ContentTeaser = require("../models/content/contentTeaser");

/**
 * Get reels (teasers) for a user, Instagram-Reels style:
 * - avoid very recent repeats
 * - prefer unseen / less seen
 * - random tie-breaking
 */
async function getReelsForUser(uuid, { limit = 10 }) {
  // Fetch teaser rows with joined content + creator + impression data
  const rows = await sequelize.query(
    `
    WITH content_last_seen AS (
  SELECT
    ct.content_id,
    MAX(uti.last_shown) AS content_last_shown,
    SUM(COALESCE(uti.impressions, 0)) AS content_impressions
  FROM content_teasers ct
  LEFT JOIN user_teaser_impressions uti
    ON uti.teaser_id = ct.id
   AND uti.user_uuid = :uuid
  GROUP BY ct.content_id
),

base AS (
  SELECT
    ct.id             AS teaser_id,
    ct.content_id     AS content_id,
    ct.url            AS teaser_url,
    ct.index_in_set   AS teaser_index,
    ct.share_link     AS share_link,

    c.title, c.description, c.thumbnail, c.teaser AS teaser_json, c.video AS video_json,
    c.age_restriction, c.is_paid,
    c.views_count, c.likes_count, c.comment_count, c.share_count,

    cr.creator_id, cr.username AS creator_username, cr.profile_image AS creator_profile_image,

    COALESCE(w.save_count, 0)         AS save_count,
    p.price                           AS price,
    COALESCE(cm.comments, '[]'::json) AS comments,

    uti.impressions  AS user_impressions,
    uti.last_shown   AS user_last_shown,

    cls.content_last_shown,
    cls.content_impressions

  FROM content_teasers ct
  JOIN content c ON c.content_id = ct.content_id
  JOIN creator cr ON cr.creator_id = c.creator_id

  LEFT JOIN user_teaser_impressions uti
    ON uti.teaser_id = ct.id
   AND uti.user_uuid = :uuid

  LEFT JOIN content_last_seen cls
    ON cls.content_id = ct.content_id

  LEFT JOIN price_lists p ON p.content_id = c.content_id

  LEFT JOIN (
    SELECT content_id, COUNT(*) AS save_count
    FROM wishlist_details
    WHERE is_deleted = 0
    GROUP BY content_id
  ) w ON w.content_id = c.content_id

  LEFT JOIN (
    SELECT
      cmt.content_id,
      JSON_AGG(JSON_BUILD_OBJECT('comment', cmt.comment) ORDER BY cmt.created_at DESC) AS comments
    FROM comments cmt
    WHERE cmt.is_deleted = 0
    GROUP BY cmt.content_id
  ) cm ON cm.content_id = c.content_id

  WHERE
    ct.is_active = TRUE
    AND c.is_deleted = 0
    AND c.status = 'processed'

    -- block filter
    AND NOT EXISTS (
      SELECT 1
      FROM blocks b
      WHERE b.blocker_uuid = :uuid
        AND (
          (b.block_type IN ('USER','CREATOR') AND b.blocked_uuid = cr.uuid)
          OR (b.block_type = 'CONTENT' AND b.blocked_content_id = c.content_id)
        )
    )

    -- reported filter
    AND NOT EXISTS (
      SELECT 1
      FROM reports r
      WHERE r.reporter_uuid = :uuid
        AND r.report_type = 'CONTENT'
        AND r.content_id = c.content_id
    )

    -- ✅ spacing rule: if content was shown recently, skip for now
    AND (
      cls.content_last_shown IS NULL
      OR cls.content_last_shown < NOW() - INTERVAL '2 hours'
    )
)

SELECT *
FROM base
ORDER BY
  COALESCE(content_impressions, 0) ASC,
  COALESCE(content_last_shown, '1970-01-01'::timestamptz) ASC,
  RANDOM()
LIMIT :limit;
    `,
    {
      type: sequelize.QueryTypes.SELECT,
      replacements: { uuid, limit },
    }
  );

  // Shape the response
  const items = rows.map((r) => ({
    teaser_id: r.teaser_id,
    content_id: r.content_id,
    creator_id: r.creator_id,
    creator_username: r.creator_username,
    video_url: r.video_json,
    teaser_url: r.teaser_url,
    share_link: r.share_link,

    title: r.title,
    description: r.description,
    thumbnail: r.thumbnail,
    stats: {
      views: Number(r.views_count || 0),
      likes: Number(r.likes_count || 0),
      comments: Number(r.comment_count || 0),
    },
    creator: {
      creator_id: r.creator_id,
      username: r.creator_username,
      profile_image: r.creator_profile_image,
    },
    comments: r.comments,
    is_paid: r.is_paid,
    price: r.price ? Number(r.price) : null,
    user_state: {
      // you can wire these from user_likes table if you have one
      liked: false,
      saved: false,
      impressions: Number(r.user_impressions || 0),
    },
  }));

  // For now, treat feed as endless random: always hasMore = true, no cursor
  return {
    items,
    nextCursor: null,
    hasMore: true,
  };
}

/**
 * Log that a user has viewed a particular teaser in the Reels feed.
 * This should be called when a reel is actually "seen" (e.g. visible > X sec).
 */
async function logReelImpression(userUuid, contentId, teaserId, t = null) {
  const tx = t || (await sequelize.transaction());

  try {
    await sequelize.query(
      `
      INSERT INTO user_teaser_impressions (user_uuid, teaser_id, content_id, impressions, last_shown)
      VALUES (:userUuid, :teaserId, :contentId, 1, now())
      ON CONFLICT (user_uuid, teaser_id)
      DO UPDATE SET
        impressions = user_teaser_impressions.impressions + 1,
        last_shown = EXCLUDED.last_shown;
      `,
      {
        replacements: { userUuid, contentId, teaserId },
        transaction: tx,
      }
    );

    if (!t) {
      await tx.commit();
    }
    return { ok: true };
  } catch (err) {
    if (!t) {
      await tx.rollback();
    }
    console.error("Error logging reel impression:", err);
    return { ok: false, error: err.message };
  }
}

module.exports = {
  getReelsForUser,
  logReelImpression,
};
