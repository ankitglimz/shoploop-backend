// src/controllers/reelsController.js
const reelsRepository = require("../repositories/reelsRepository");
const logger = require("../utils/logger"); // use your existing logger

exports.getReelsFeed = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    if (!uuid) {
      return res.status(401).json({
        status: false,
        code: 401,
        message: "Unauthorized",
      });
    }

    const limit = Number(req.query.limit) || 10;

    const result = await reelsRepository.getReelsForUser(uuid, { limit });

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Reels fetched successfully",
      items: result.items,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  } catch (error) {
    console.log("Error in getReelsFeed:", error);
    logger.logError("Error in getReelsFeed:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
    });
  }
};

exports.logReelImpression = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    if (!uuid) {
      return res.status(401).json({
        status: false,
        code: 401,
        message: "Unauthorized",
      });
    }

    const { teaser_id, content_id } = req.body;

    if (!teaser_id || !content_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "teaser_id and content_id are required",
      });
    }

    const result = await reelsRepository.logReelImpression(
      uuid,
      content_id,
      teaser_id
    );

    if (!result.ok) {
      return res.status(500).json({
        status: false,
        code: 500,
        message: "Failed to log impression",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Impression logged",
    });
  } catch (error) {
    logger.logError("Error in logReelImpression:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
    });
  }
};
