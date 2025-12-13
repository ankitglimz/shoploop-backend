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
   WITH base AS (
  SELECT
    -- Reels / teaser fields
    ct.id             AS teaser_id,
    ct.content_id     AS content_id,
    ct.url            AS teaser_url,
    ct.index_in_set   AS teaser_index,
    ct.share_link     AS share_link,

    -- Content fields
    c.title           AS title,
    c.description     AS description,
    c.thumbnail       AS thumbnail,
    c.teaser          AS teaser_json,
    c.video           AS video_json,
    c.age_restriction,
    c.is_paid,
    c.views_count     AS views_count,
    c.likes_count     AS likes_count,
    c.comment_count   AS comment_count,
    c.share_count     AS share_count,

    -- Creator fields
    cr.creator_id     AS creator_id,
    cr.username       AS creator_username,
    cr.profile_image  AS creator_profile_image,

    -- Aggregates from wishlist and comments
    COALESCE(w.save_count, 0)         AS save_count,
    p.price                           AS price,
    COALESCE(cm.comments, '[]'::json) AS comments,

    -- User-specific teaser impression
    uti.impressions  AS user_impressions,
    uti.last_shown   AS user_last_shown

  FROM content_teasers ct
  JOIN content c
    ON c.content_id = ct.content_id
  JOIN creator cr
    ON cr.creator_id = c.creator_id

  -- user-specific impressions
  LEFT JOIN user_teaser_impressions uti
    ON uti.teaser_id = ct.id
   AND uti.user_uuid = :uuid

  -- price (if any)
  LEFT JOIN price_lists p
    ON p.content_id = c.content_id

  -- wishlist save_count
  LEFT JOIN (
    SELECT content_id, COUNT(*) AS save_count
    FROM wishlist_details
    WHERE is_deleted = 0
    GROUP BY content_id
  ) w ON w.content_id = c.content_id

  -- aggregated comments JSON
  LEFT JOIN (
    SELECT
      cmt.content_id,
      JSON_AGG(
        JSON_BUILD_OBJECT('comment', cmt.comment)
        ORDER BY cmt.created_at DESC
      ) AS comments
    FROM comments cmt
    WHERE cmt.is_deleted = 0
    GROUP BY cmt.content_id
  ) cm ON cm.content_id = c.content_id

  WHERE
    ct.is_active = TRUE
    AND c.is_deleted = 0
    AND c.status = 'processed'

    -- ✅ (A) Don't show blocked creator/content for this user
    AND NOT EXISTS (
      SELECT 1
      FROM blocks b
      WHERE b.blocker_uuid = :uuid
        AND (
          -- creator/user block (replace cr.user_uuid with your actual FK to users.uuid)
          (b.block_type IN ('USER', 'CREATOR') AND b.blocked_uuid = cr.user_uuid)
          OR
          -- content block
          (b.block_type = 'CONTENT' AND b.blocked_content_id = c.content_id)
        )
    )

    -- ✅ (B) Don't show content reported by this user
    AND NOT EXISTS (
      SELECT 1
      FROM reports r
      WHERE r.reporter_uuid = :uuid
        AND r.report_type = 'CONTENT'
        AND r.content_id = c.content_id
    )
),
ranked AS (
  SELECT
    base.*,

    -- ✅ Pick only ONE teaser per content for this response
    ROW_NUMBER() OVER (
      PARTITION BY base.content_id
      ORDER BY
        -- Prefer teaser not shown / cooled down
        CASE
          WHEN base.user_last_shown IS NULL THEN 0
          WHEN base.user_last_shown < NOW() - INTERVAL '2 hours' THEN 1
          ELSE 2
        END ASC,
        COALESCE(base.user_impressions, 0) ASC,
        COALESCE(base.user_last_shown, '1970-01-01'::timestamptz) ASC,
        -- Tie-break within same content
        base.teaser_index ASC,
        RANDOM()
    ) AS rn
  FROM base
)

SELECT *
FROM ranked
WHERE rn = 1

ORDER BY
  CASE
    WHEN user_last_shown IS NULL THEN 0
    WHEN user_last_shown < NOW() - INTERVAL '2 hours' THEN 1
    ELSE 2
  END ASC,
  COALESCE(user_impressions, 0)                        ASC,
  COALESCE(user_last_shown, '1970-01-01'::timestamptz) ASC,
  RANDOM()

LIMIT :limit;

;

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
