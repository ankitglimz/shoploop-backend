// controllers/searchController.js
const searchRepository = require("../repositories/searchRepository");
const logger = require("../utils/logger");
const SearchLog = require("../models/searchLogs/searchLog");
const userRepository = require("../repositories/userRepository");

exports.search = async (req, res) => {
  try {
    const { q, type, page, limit } = req.query;
    const uuid = req.headers.uuid; // Optional - user may not be logged in

    if (!q || q.trim().length === 0) {
      return res.status(400).json({
        status: false,
        message: "Query parameter 'q' is required",
      });
    }

    const searchType = ["all", "content", "creator"].includes(type)
      ? type
      : "all";
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;

    const result = await searchRepository.getUnifiedSearchResults(
      q.trim(),
      searchType,
      pageNum,
      limitNum
    );

    if (!result.ok) {
      return res.status(500).json({
        status: false,
        message: result.message || "Search failed",
        error: result.error,
      });
    }

    // Log the search query for analytics
    try {
      let user_id = null;
      if (uuid) {
        const user = await userRepository.findUserByUUID(uuid);
        user_id = user?.user_id || null;
      }

      const totalResults =
        (result.data?.contents?.length || 0) +
        (result.data?.creators?.length || 0);

      await SearchLog.create({
        user_id: user_id,
        uuid: uuid || null,
        query_text: q.trim(),
        search_type: searchType,
        result_count: totalResults,
        search_date: new Date(),
      });
    } catch (logError) {
      // Don't fail the search if logging fails
      logger?.error?.("Failed to log search:", logError);
    }

    return res.json({
      status: true,
      message: "Search results fetched successfully",
      data: result.data,
    });
  } catch (error) {
    logger?.error?.("searchController.search error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.logSearchClick = async (req, res) => {
  try {
    const { search_id, result_id, result_type } = req.body;

    if (!search_id || !result_id || !result_type) {
      return res.status(400).json({
        status: false,
        message: "search_id, result_id, and result_type are required",
      });
    }

    await SearchLog.update(
      {
        clicked_result_id: result_id,
        clicked_result_type: result_type,
      },
      {
        where: { search_id: search_id },
      }
    );

    return res.json({
      status: true,
      message: "Search click logged successfully",
    });
  } catch (error) {
    logger?.error?.("searchController.logSearchClick error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to log search click",
      error: error.message,
    });
  }
};

exports.getSearchAnalytics = async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const uuid = req.headers.uuid;

    // Verify user is a creator or admin
    const user = await userRepository.findUserByUUID(uuid);
    if (!user || user.is_creator !== 1) {
      return res.status(403).json({
        status: false,
        message: "Only creators can access search analytics",
      });
    }

    const analytics = await searchRepository.getSearchAnalytics(
      parseInt(days, 10)
    );

    return res.json({
      status: true,
      message: "Search analytics fetched successfully",
      data: analytics,
    });
  } catch (error) {
    logger?.error?.("searchController.getSearchAnalytics error:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch search analytics",
      error: error.message,
    });
  }
};
