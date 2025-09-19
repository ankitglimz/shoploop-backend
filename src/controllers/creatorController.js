const Joi = require("joi");
const jwt = require("jsonwebtoken");
const creatorValidation = require("../validations/creatorValidation.js");
const creatorRepository = require("../repositories/creatorRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const userRepository = require("../repositories/userRepository");
const {
  smartUpload,
  multipartUpload,
  generateFileHash,
} = require("../utils/s3Upload");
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

    if (body.playlist_id != null) {
      const result = await creatorRepository.getPlaylistById(body.playlist_id);
      if (!result) {
        return res.status(404).json({
          status: false,
          code: 404,
          message: "Playlist not found",
        });
      }
    }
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

    // Upload content with smart upload (hashing + multipart)
    const result = await creatorRepository.uploadContent(
      uuid,
      contentData,
      req.files.video[0],
      req.files.thumbnail[0],
      req.files.teaser?.[0] || null,
      { useSmartUpload: true }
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

exports.getAllContent = async (req, res) => {
  try {
    const result = await creatorRepository.getAllContent();
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to fetch content",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      result,
    });
  } catch (error) {
    logger.logError("Error creating wishlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};
