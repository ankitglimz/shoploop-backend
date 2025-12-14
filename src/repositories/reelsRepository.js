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
    WITH RECURSIVE
params AS (
  SELECT
    :uuid::uuid AS user_uuid,
    10::int   AS gap,
    :limit::int AS lim,
    COALESCE(30::int, 5) AS bucket_size
),

content_last_seen AS (
  SELECT
    ct.content_id,
    MAX(uti.last_shown) AS content_last_shown,
    SUM(COALESCE(uti.impressions, 0)) AS content_impressions
  FROM content_teasers ct
  CROSS JOIN params p
  LEFT JOIN user_teaser_impressions uti
    ON uti.teaser_id = ct.id
   AND uti.user_uuid = p.user_uuid
  GROUP BY ct.content_id
),

candidates AS (
  SELECT
    ct.id             AS teaser_id,
    ct.content_id     AS content_id,
    ct.url            AS teaser_url,
    ct.index_in_set   AS teaser_index,
    ct.share_link     AS share_link,

    c.title,
    c.description,
    c.thumbnail,
    c.teaser          AS teaser_json,
    c.video           AS video_json,
    c.age_restriction,
    c.is_paid,
    c.views_count,
    c.likes_count,
    c.comment_count,
    c.share_count,

    cr.creator_id,
    cr.username       AS creator_username,
    cr.profile_image  AS creator_profile_image,

    COALESCE(w.save_count, 0)         AS save_count,
    pl.price                          AS price,
    COALESCE(cm.comments, '[]'::json) AS comments,

    uti.impressions   AS user_impressions,
    uti.last_shown    AS user_last_shown,

    cls.content_last_shown,
    cls.content_impressions

  FROM content_teasers ct
  JOIN content c
    ON c.content_id = ct.content_id
  JOIN creator cr
    ON cr.creator_id = c.creator_id

  CROSS JOIN params p

  LEFT JOIN user_teaser_impressions uti
    ON uti.teaser_id = ct.id
   AND uti.user_uuid = p.user_uuid

  LEFT JOIN content_last_seen cls
    ON cls.content_id = ct.content_id

  LEFT JOIN price_lists pl
    ON pl.content_id = c.content_id

  LEFT JOIN (
    SELECT content_id, COUNT(*) AS save_count
    FROM wishlist_details
    WHERE is_deleted = 0
    GROUP BY content_id
  ) w
    ON w.content_id = c.content_id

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
  ) cm
    ON cm.content_id = c.content_id

  WHERE
    ct.is_active = TRUE
    AND c.is_deleted = 0
    AND c.status = 'processed'

    -- 🚫 blocked filter (creator/user + content)
    AND NOT EXISTS (
      SELECT 1
      FROM blocks b
      WHERE b.blocker_uuid = p.user_uuid
        AND (
          (b.block_type IN ('USER','CREATOR') AND b.blocked_uuid = cr.uuid)
          OR (b.block_type = 'CONTENT' AND b.blocked_content_id = c.content_id)
        )
    )

    -- 🚫 reported filter (content)
    AND NOT EXISTS (
      SELECT 1
      FROM reports r
      WHERE r.reporter_uuid = p.user_uuid
        AND r.report_type = 'CONTENT'
        AND r.content_id = c.content_id
    )
),

seed AS (
  SELECT
    c.*,
    ARRAY[c.content_id] AS last_contents,
    ARRAY[c.teaser_id]  AS picked_teasers,
    1                   AS pos
  FROM candidates c
  ORDER BY
    COALESCE(c.content_impressions, 0) ASC,
    COALESCE(c.content_last_shown, '1970-01-01'::timestamptz) ASC,
    COALESCE(c.user_impressions, 0) ASC,
    COALESCE(c.user_last_shown, '1970-01-01'::timestamptz) ASC,
    c.teaser_index ASC,
    RANDOM()
  LIMIT 1
),

feed AS (
  SELECT * FROM seed

  UNION ALL

  SELECT
    nxt.*,

    CASE
      WHEN array_length(f.last_contents, 1) < (SELECT gap FROM params)
        THEN f.last_contents || nxt.content_id
      ELSE
        f.last_contents[2:array_length(f.last_contents, 1)] || nxt.content_id
    END AS last_contents,

    f.picked_teasers || nxt.teaser_id AS picked_teasers,
    f.pos + 1 AS pos

  FROM feed f
  JOIN LATERAL (

    -- 1️⃣ Strict spacing (preferred)
    (
      SELECT c.*
      FROM candidates c
      WHERE NOT (c.teaser_id = ANY(f.picked_teasers))
        AND NOT (c.content_id = ANY(f.last_contents))
      ORDER BY
        COALESCE(c.content_impressions, 0) ASC,
        COALESCE(c.content_last_shown, '1970-01-01'::timestamptz) ASC,
        COALESCE(c.user_impressions, 0) ASC,
        COALESCE(c.user_last_shown, '1970-01-01'::timestamptz) ASC,
        c.teaser_index ASC,
        RANDOM()
      LIMIT 1
    )

    UNION ALL

    -- 2️⃣ Avoid immediate repeat
    (
      SELECT c.*
      FROM candidates c
      WHERE NOT (c.teaser_id = ANY(f.picked_teasers))
        AND c.content_id <> f.content_id
      ORDER BY
        COALESCE(c.content_impressions, 0) ASC,
        COALESCE(c.content_last_shown, '1970-01-01'::timestamptz) ASC,
        COALESCE(c.user_impressions, 0) ASC,
        COALESCE(c.user_last_shown, '1970-01-01'::timestamptz) ASC,
        c.teaser_index ASC,
        RANDOM()
      LIMIT 1
    )

    UNION ALL

    -- 3️⃣ Last fallback
    (
      SELECT c.*
      FROM candidates c
      WHERE NOT (c.teaser_id = ANY(f.picked_teasers))
      ORDER BY
        COALESCE(c.content_impressions, 0) ASC,
        COALESCE(c.content_last_shown, '1970-01-01'::timestamptz) ASC,
        COALESCE(c.user_impressions, 0) ASC,
        COALESCE(c.user_last_shown, '1970-01-01'::timestamptz) ASC,
        c.teaser_index ASC,
        RANDOM()
      LIMIT 1
    )

    LIMIT 1
  ) nxt ON TRUE
  WHERE f.pos < (SELECT lim FROM params)
)

-- ✅ FINAL OUTPUT: "Light shuffle" while keeping spacing mostly intact
SELECT
  teaser_id, content_id, teaser_url, teaser_index, share_link,
  title, description, thumbnail, teaser_json, video_json,
  age_restriction, is_paid, views_count, likes_count, comment_count, share_count,
  creator_id, creator_username, creator_profile_image,
  save_count, price, comments,
  user_impressions, user_last_shown
FROM (
  SELECT
    f.*,
    FLOOR((f.pos - 1) / (SELECT bucket_size FROM params))::int AS shuffle_bucket
  FROM feed f
) x
ORDER BY
  x.shuffle_bucket ASC,
  RANDOM();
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
