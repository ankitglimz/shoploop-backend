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
    SELECT
      ct.id            AS teaser_id,
      ct.content_id    AS content_id,
      ct.url           AS teaser_url,
      ct.duration_sec  AS teaser_duration,
      c.title          AS title,
      c.thumbnail      AS thumbnail,
      c.views_count    AS views_count,
      c.likes_count    AS likes_count,
      c.comment_count  AS comment_count,
      cr.creator_id    AS creator_id,
      cr.username      AS creator_username,
      cr.profile_image AS creator_profile_image,
      uti.impressions  AS user_impressions,
      uti.last_shown   AS user_last_shown
    FROM content_teasers ct
    JOIN content c
      ON c.content_id = ct.content_id
    JOIN creators cr
      ON cr.creator_id = c.creator_id
    LEFT JOIN user_teaser_impressions uti
      ON uti.teaser_id = ct.id
     AND uti.user_uuid = :userUuid
    WHERE ct.is_active = true
      AND c.is_deleted = 0
      AND c.is_published = 1
      -- avoid very fresh repeats: you can tune this window
      AND (
        uti.last_shown IS NULL
        OR uti.last_shown < now() - interval '2 hours'
      )
    ORDER BY
      COALESCE(uti.impressions, 0) ASC,                        -- unseen first
      COALESCE(uti.last_shown, '1970-01-01'::timestamptz) ASC, -- longest ago
      random()
    LIMIT :limit;
    `,
    {
      type: sequelize.QueryTypes.SELECT,
      replacements: { userUuid, limit },
    }
  );

  // Shape the response
  const items = rows.map((r) => ({
    teaser_id: r.teaser_id,
    content_id: r.content_id,
    video_url: r.teaser_url,
    duration_sec: r.teaser_duration,
    title: r.title,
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
