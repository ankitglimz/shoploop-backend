// controllers/searchController.js
const searchRepository = require("../repositories/searchRepository");
const logger = require("../utils/logger"); // if you have a logger

exports.search = async (req, res) => {
  try {
    const { q, type, page, limit } = req.query;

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
