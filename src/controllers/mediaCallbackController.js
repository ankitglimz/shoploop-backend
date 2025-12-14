require("dotenv").config();
const ContentTeaser = require("../models/content/contentTeaser");
const Content = require("../models/content/content");
const sequelize = require("../models/index");
const logger = require("../utils/logger");

exports.handleTeaserComplete = async (req, res) => {
  try {
    // 1) Check shared secret
    const apiKey = req.headers["x-internal-key"];
    console.log("Received API Key:", apiKey);
    if (!apiKey || apiKey !== process.env.LAMBDA_INTERNAL_KEY) {
      return res.status(401).json({
        status: false,
        code: 401,
        message: "Unauthorized",
      });
    }

    // 2) Validate payload
    const { content_id, teaser_index, url, s3_key } = req.body;
    console.log("Teaser complete payload:", req.body);
    if (
      (!content_id && content_id !== 0) || // allow 0 but not undefined/null
      teaser_index === undefined ||
      teaser_index === null ||
      !url ||
      !s3_key
    ) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "content_id, teaser_index, url and s3_key are required",
      });
    }
    const result = await Content.findOne({ where: { content_id } });
    if (!result) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Content not found",
      });
    }
    console.log(result);
    const slug = result.title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "") // remove special chars
      .replace(/\s+/g, "-"); // replace spaces with -

    const share_link = `https://www.glimznow.com/video/${slug}?t=${teaser_index}&c=${content_id}  `;
    console.log("Generated share link:", share_link);
    // 3) Upsert teaser in DB (one row per content + index)
    const row = await ContentTeaser.create({
      content_id,
      index_in_set: teaser_index,
      url,
      s3_key,
      is_active: true,
      share_link: share_link,
      // If you added a `teaser` JSON column in this table, you can store full JSON too:
      // teaser,
    });

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Teaser saved",
      data: row,
    });
  } catch (err) {
    logger.logError("Error in handleTeaserComplete:", err);
    console.log("Error in handleTeaserComplete:", err);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
    });
  }
};
