require("dotenv").config();
const ContentTeaser = require("../models/content/contentTeaser");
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

    // 3) Upsert teaser in DB (one row per content + index)
    const [teaser] = await ContentTeaser.upsert(
      {
        content_id,
        index_in_set: teaser_index,
        url,
        s3_key,
        // duration_sec: duration_sec || null,
        is_active: true,
      },
      {
        returning: true,
        conflictFields: ["content_id", "index_in_set"],
      }
    );

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Teaser saved",
      data: teaser,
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
