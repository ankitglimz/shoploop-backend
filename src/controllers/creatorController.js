const Joi = require("joi");
const jwt = require("jsonwebtoken");
const creatorValidation = require("../validations/creatorValidation.js");
const creatorRepository = require("../repositories/creatorRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const userRepository = require("../repositories/userRepository");
const {
  contentUploadSchema,
  playlistSchema,
  updatePlaylistSchema,
  reorderPlaylistSchema,
} = creatorValidation;

exports.createCreator = async (req, res) => {
  const data = req.body;
  const { error } = creatorValidation.creatorSchema.validate(data);
  if (error)
    return res.json({
      status: false,
      code: 202,
      message: error.details[0].message,
    });

  try {
    const uuid = req.headers["uuid"];
    const {
      first_name,
      last_name,
      username,
      email,
      channel_name,
      channel_link,
      subscribers,
      content_length,
    } = req.body;
    const existingUser = await creatorRepository.getCreatorDetail(uuid);
    if (existingUser) {
      return res.json({
        status: false,
        code: 409,
        message: "User already registered!!",
      });
    }
    const existingEmail = await creatorRepository.getEmail(email);
    if (existingEmail) {
      return res.status(409).json({
        status: false,
        code: 409,
        message: "Email already in use!!",
      });
    }
    const existingUsername = await creatorRepository.getUsername(username);
    if (existingUsername) {
      return res.status(409).json({
        status: false,
        code: 409,
        message: "Username not available",
      });
    }

    const isCreator = 1;
    await userRepository.updateUser(uuid, isCreator);
    const creator = await creatorRepository.createCreator(
      uuid,
      first_name,
      last_name,
      email,
      username,
      channel_name,
      channel_link,
      subscribers,
      content_length,
      req.file
    );
    return res.json({
      status: true,
      code: 200,
      message: "Creator registered",
      creator,
    });
  } catch (error) {
    logger.logError(error);
    return res.json({
      status: false,
      code: 500,
      message: "Server error",
    });
  }
};

exports.getCreatorDetail = async (req, res) => {
  const uuid = req.headers["uuid"];
  const creatorDetail = await creatorRepository.getCreatorDetail(uuid);
  if (!creatorDetail) {
    return res.json({
      status: true,
      code: 200,
      message: "Creator is not Registered",
    });
  }
  return res.json({
    status: true,
    code: 200,
    message: "Creator is Registered",
    creatorDetail,
  });
};
/**
 * Upload content (video, thumbnail, teaser)
 * @param {Object} req - Express request object
 * @param {Object} req.body - Content data
 * @param {Object} req.files - Uploaded files
 * @param {Object} res - Express response object
 */
exports.uploadContent = async (req, res) => {
  try {
    // Clean up request body
    const body = { ...req.body };

    // Convert empty strings to null for optional fields
    if (body.playlist_id === "") {
      body.playlist_id = null;
    }

    // Validate request body
    // const { error } = contentUploadSchema.validate(body);
    // if (error) {
    //   return res.status(400).json({
    //     status: false,
    //     code: 400,
    //     message: error.details[0].message,
    //   });
    // }

    // Check if required files are present
    if (!req.files?.video?.[0] || !req.files?.thumbnail?.[0]) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Video and thumbnail files are required",
      });
    }

    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    // Prepare content data
    const contentData = {
      ...req.body,
      creator_id: creator.creator_id,
      uuid: uuid,
    };

    // Upload content
    const result = await creatorRepository.uploadContent(
      uuid,
      contentData,
      req.files.video[0],
      req.files.thumbnail[0],
      req.files.teaser?.[0] || null
    );

    // Handle repository response
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to upload content",
        error: result.error,
      });
    }

    return res.status(201).json({
      status: true,
      code: 201,
      message: "Content uploaded successfully",
      data: result.data || result,
    });
  } catch (error) {
    logger.logError("Error in uploadContent:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

/**
 * Get content by ID
 * @param {Object} req - Express request object
 * @param {string} req.params.contentId - ID of the content to retrieve
 * @param {Object} res - Express response object
 */
exports.getContentById = async (req, res) => {
  try {
    const { contentId } = req.params;

    if (!contentId) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }

    const result = await creatorRepository.getContentById(contentId);

    // Handle case when content is not found
    if (!result) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Content not found",
      });
    }

    // Handle repository error response
    if (result.ok === false) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to fetch content",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Content retrieved successfully",
      data: result,
    });
  } catch (error) {
    logger.error("Error in getContentById:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

/**
 * Get paginated content for a creator
 * @param {Object} req - Express request object
 * @param {string} req.headers.uuid - Creator's UUID from headers
 * @param {string|number} [req.query.page=1] - Page number for pagination
 * @param {string|number} [req.query.limit=10] - Number of items per page
 * @param {Object} res - Express response object
 */
exports.getCreatorContent = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
    const uuid = req.headers["uuid"];

    if (!uuid) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Creator UUID is required in headers",
      });
    }

    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.getCreatorContent(
      creator.creator_id,
      page,
      limit
    );

    // Handle repository error response
    if (result && result.ok === false) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to fetch content",
        error: result.error,
      });
    }

    // Handle case when no content found
    if (!result || (Array.isArray(result.rows) && result.rows.length === 0)) {
      return res.status(200).json({
        status: true,
        code: 200,
        message: "No content found",
        data: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
      });
    }

    // Handle both direct result and { rows, count } format
    const items = Array.isArray(result) ? result : result.rows || [];
    const total = result.count || result.total || items.length;
    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Content retrieved successfully",
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrevious: page > 1,
      },
    });
  } catch (error) {
    logger.logError("Error in getCreatorContent:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};

// Create a new playlist
exports.createPlaylist = async (req, res) => {
  try {
    // Validate request body
    const { error } = playlistSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: error.details[0].message,
      });
    }

    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.createPlaylist(
      creator.creator_id,
      uuid,
      req.body
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to create playlist",
        error: result.error,
      });
    }

    return res.status(201).json({
      status: true,
      code: 201,
      message: "Playlist created successfully",
      data: result.data,
    });
  } catch (error) {
    logger.error("Error creating playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get playlist details
exports.getPlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;
    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.getPlaylistDetails(
      playlistId,
      creator.creator_id
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to get playlist",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Playlist retrieved successfully",
      data: result.data,
    });
  } catch (error) {
    logger.error("Error getting playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get creator's playlists
exports.getCreatorPlaylists = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.getCreatorPlaylists(
      creator.creator_id,
      parseInt(page),
      parseInt(limit)
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to get playlists",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Playlists retrieved successfully",
      data: result.data,
    });
  } catch (error) {
    logger.error("Error getting creator playlists:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Update playlist
exports.updatePlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;

    // Validate request body
    const { error } = updatePlaylistSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: error.details[0].message,
      });
    }

    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.updatePlaylist(
      playlistId,
      creator.creator_id,
      req.body
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to update playlist",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Playlist updated successfully",
    });
  } catch (error) {
    logger.error("Error updating playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Delete playlist
exports.deletePlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;
    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.deletePlaylist(
      playlistId,
      creator.creator_id
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to delete playlist",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Playlist deleted successfully",
    });
  } catch (error) {
    logger.error("Error deleting playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Add content to playlist
exports.addToPlaylist = async (req, res) => {
  try {
    const { playlistId, contentId } = req.params;
    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.addToPlaylist(
      playlistId,
      contentId,
      creator.creator_id,
      uuid
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to add content to playlist",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Content added to playlist successfully",
    });
  } catch (error) {
    logger.error("Error adding to playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Reorder playlist items
exports.reorderPlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;

    // Validate request body
    const { error, value } = reorderPlaylistSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: error.details[0].message,
      });
    }

    const uuid = req.headers["uuid"];
    const creator = await creatorRepository.getCreatorDetail(uuid);

    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.reorderPlaylist(
      playlistId,
      creator.creator_id,
      value
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message || "Failed to reorder playlist",
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Playlist reordered successfully",
    });
  } catch (error) {
    logger.error("Error reordering playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};
