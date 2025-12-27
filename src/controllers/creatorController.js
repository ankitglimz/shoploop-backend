const Joi = require("joi");
const jwt = require("jsonwebtoken");
const creatorValidation = require("../validations/creatorValidation.js");
const creatorRepository = require("../repositories/creatorRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const userRepository = require("../repositories/userRepository");
const Creators = require("../models/creator/creators");
const Content = require("../models/content/content");
const Playlist = require("../models/playlist/playlist");
const PlaylistDetails = require("../models/playlist/playlist_details");
const PriceList = require("../models/price/priceList");
const sequelize = require("../models/index"); // adjust
const Users = require("../models/user/users");
// const {
//   contentUploadSchema,
//   playlistSchema,
//   updatePlaylistSchema,
//   reorderPlaylistSchema,
// } = creatorValidation;

function parseBool(v) {
  return v === true || v === "true" || v === 1 || v === "1";
}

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
    if (email !== undefined) {
      const existingEmail = await creatorRepository.getEmail(email);
      if (existingEmail) {
        return res.status(409).json({
          status: false,
          code: 409,
          message: "Email already in use!!",
        });
      }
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

    const creator = await creatorRepository.createCreator(
      uuid,
      first_name || null,
      last_name || null,
      email || null,
      username,
      channel_name,
      channel_link,
      subscribers,
      content_length,
      req.file
    );
    await userRepository.updateUser(uuid, isCreator, username, email);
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

exports.getCreatorDetailById = async (req, res) => {
  const { creatorId } = req.params;
  const creatorDetail = await creatorRepository.getCreatorDetailById(creatorId);
  if (!creatorDetail) {
    return res.status(404).json({
      status: false,
      code: 404,
      message: "Creator not found",
    });
  }
  return res.json({
    status: true,
    code: 200,
    message: "Creator found",
    creatorDetail,
  });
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

exports.updateCreator = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const updateData = req.body;

    // Optional: Add validation for updateData here using Joi

    const result = await creatorRepository.updateCreator(uuid, updateData);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to update creator",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Creator profile updated successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error updating creator:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// exports.deleteCreator = async (req, res) => {
//   try {
//     const uuid = req.headers["uuid"];

//     const result = await creatorRepository.deleteCreator(uuid);

//     if (!result.ok) {
//       return res.status(result.code || 500).json({
//         status: false,
//         message: result.message || "Failed to delete creator account",
//         error: result.error,
//       });
//     }

//     return res.json({
//       status: true,
//       message: result.message,
//     });
//   } catch (error) {
//     logger.logError("Error deleting creator:", error);
//     return res.status(500).json({
//       status: false,
//       code: 500,
//       message: "Internal server error",
//       error: error.message,
//     });
//   }
// };

exports.getCreatorWatchHours = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { creator_id } = await creatorRepository.getCreatorDetail(uuid);

    if (!creator_id) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Creator ID is required",
      });
    }

    const result = await creatorRepository.getCreatorWatchHours(creator_id);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to fetch watch hours",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Watch hours fetched successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error fetching creator watch hours:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.deleteContent = async (req, res) => {
  try {
    const { contentId } = req.params;
    const uuid = req.headers["uuid"];

    const creator = await creatorRepository.getCreatorDetail(uuid);
    if (!creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found",
      });
    }

    const result = await creatorRepository.deleteContent(
      creator.creator_id,
      contentId
    );

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to delete content",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: result.message,
    });
  } catch (error) {
    logger.logError("Error deleting content:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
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
    console.log("Uploading Start");

    // Clone and clean body
    const body = { ...req.body };

    // Convert empty strings to null for optional fields
    if (body.playlist_id === "") {
      body.playlist_id = null;
    }

    // If playlist_id is provided, verify that playlist exists
    if (body.playlist_id != null) {
      const playlistCheck = await creatorRepository.getPlaylistById(
        body.playlist_id
      );
      if (!playlistCheck) {
        return res.status(404).json({
          status: false,
          code: 404,
          message: "Playlist not found",
        });
      }
    }

    // Check if required files are present (video + thumbnail are mandatory)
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
      ...body,
      creator_id: creator.creator_id,
      uuid,
    };

    console.log("Files:", req.files);

    // Extract files from multer
    const videoFile = req.files.video[0];
    const thumbnailFile = req.files.thumbnail[0];
    const teaserFiles = req.files.teaser || []; // 👈 multiple teasers as array
    console.log("Uploading Content");
    // Call repository (now accepts teaserFiles array)
    const result = await creatorRepository.uploadContent(
      uuid,
      contentData,
      videoFile,
      thumbnailFile,
      teaserFiles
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
    console.log("Error in uploadContent:", error);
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
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const result = await creatorRepository.getAllContent(page, limit);
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: "Failed to fetch content",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: result.message,
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    logger.logError("Error fetching content:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get creator's content with pagination and filtering
exports.getCreatorContent = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      sortBy = "created_at",
      sortOrder = "DESC",
    } = req.query;
    const creator_id = decodeURIComponent(req.query.creator_id);
    // const { creator_id } = req.query; // Assuming creator_id is set in auth middleware

    const result = await creatorRepository.getContentList({
      page: parseInt(page),
      limit: parseInt(limit),
      sortBy,
      sortOrder,
      creatorId: creator_id,
    });

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to fetch content",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      result: result.data,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    });
  } catch (error) {
    logger.logError("Error getting creator content:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Create a new playlist
exports.createPlaylist = async (req, res) => {
  try {
    const { playlist_title, bundle_price } = req.body;
    const uuid = req.headers["uuid"];

    const playlist = await creatorRepository.createPlaylist({
      uuid,
      playlist_title,
      bundle_price: parseFloat(bundle_price) || 0,
    });

    if (!playlist.ok) {
      return res.status(playlist.code || 500).json({
        status: false,
        message: playlist.message || "Failed to create playlist",
        error: playlist.error,
      });
    }

    return res.status(201).json({
      status: true,
      message: "Playlist created successfully",
      data: playlist.data,
    });
  } catch (error) {
    logger.logError("Error creating playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get all playlists for a creator
exports.getCreatorPlaylists = async (req, res) => {
  try {
    const creator_id = req.query.creator_id;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const playlists = await creatorRepository.getCreatorPlaylists(
      creator_id,
      page,
      limit
    );

    if (!playlists.ok) {
      return res.status(playlists.code || 500).json({
        status: false,
        message: playlists.message || "Failed to fetch playlists",
        error: playlists.error,
      });
    }

    return res.json({
      status: true,
      data: playlists.data,
      pagination: playlists.pagination,
    });
  } catch (error) {
    logger.logError("Error getting creator playlists:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Get a single playlist by ID
exports.getPlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;
    // const uuid = req.headers["uuid"];

    const playlist = await creatorRepository.getPlaylistById(playlistId);

    if (!playlist.ok) {
      return res.status(playlist.code || 404).json({
        status: false,
        message: playlist.message || "Playlist not found",
        error: playlist.error,
      });
    }

    return res.json({
      status: true,
      data: playlist.data,
    });
  } catch (error) {
    logger.logError("Error getting playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Update a playlist
exports.updatePlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;
    const updates = req.body;
    const uuid = req.headers["uuid"];

    const result = await creatorRepository.updatePlaylist({
      playlistId,
      uuid,
      updates,
    });

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to update playlist",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Playlist updated successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error updating playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Delete a playlist
exports.deletePlaylist = async (req, res) => {
  try {
    const { playlistId } = req.params;
    const uuid = req.headers["uuid"];

    const result = await creatorRepository.deletePlaylist(playlistId, uuid);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to delete playlist",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Playlist deleted successfully",
    });
  } catch (error) {
    logger.logError("Error deleting playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// Add content to a playlist
exports.addToPlaylist = async (req, res) => {
  try {
    const { playlistId, contentId } = req.params;
    const uuid = req.headers["uuid"];
    const { price } = req.body;

    const result = await creatorRepository.addContentToPlaylist({
      playlistId,
      contentId,
      uuid,
    });

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to add content to playlist",
        error: result.error,
      });
    }

    return res.status(201).json({
      status: true,
      message: "Content added to playlist successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error adding content to playlist:", error);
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
    const { contentIds } = req.body;
    const uuid = req.headers["uuid"];

    const result = await creatorRepository.reorderPlaylist({
      playlistId,
      contentIds,
      uuid,
    });

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to reorder playlist",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Playlist reordered successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error reordering playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.deletePlaylistContent = async (req, res) => {
  try {
    const { playlistId, contentIds } = req.body;
    const uuid = req.headers.uuid;
    console.log(uuid);
    const result = await creatorRepository.deletePlaylistContent(
      playlistId,
      contentIds,
      uuid
    );
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to delete content from playlist",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "Content deleted from playlist successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error deleting content from playlist:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.getEarnings = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { creator_id } = await creatorRepository.getCreatorDetail(uuid);
    const result = await creatorRepository.getEarnings(creator_id);
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to fetch earnings",
        error: result.error,
      });
    }
    return res.json({
      status: true,
      message: "Earnings fetched successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error fetching earnings:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.publish = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      tags,
      adult,
      is_paid,
      price,
      is_playlist,
      playlist_id,

      content_video_key,
      teaser_video_keys,
      thumbnail_key,
    } = req.body;

    if (!title || !category) {
      return res
        .status(400)
        .json({ status: false, message: "title & category required" });
    }
    if (!content_video_key) {
      return res
        .status(400)
        .json({ status: false, message: "content_video_key required" });
    }
    if (!Array.isArray(teaser_video_keys) || teaser_video_keys.length === 0) {
      return res
        .status(400)
        .json({ status: false, message: "teaser_video_keys[] required" });
    }

    const creatorId = req.user?.creator_id || req.user?.id;

    // Save to DB (example schema)
    const row = await Content.create({
      creator_id: creatorId,
      title,
      description: description || "",
      category,
      tags: JSON.stringify(tags || []),
      adult: !!adult,
      is_paid: !!is_paid,
      price: Number(price || 0),
      is_playlist: !!is_playlist,
      playlist_id: playlist_id || null,

      content_video_key,
      teaser_video_keys: JSON.stringify(teaser_video_keys),
      thumbnail_key: thumbnail_key || null,

      status: "uploaded", // later you can mark "processing" after MediaConvert
    });

    return res.json({
      status: true,
      data: { content_id: row.content_id || row.id },
    });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
};

exports.createDraft = async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const uuid = req.headers["uuid"];
    if (!uuid) {
      await t.rollback();
      return res
        .status(401)
        .json({ status: false, message: "uuid header missing" });
    }
    const creatorDetail = await Creators.findOne({
      where: { uuid },
      raw: true,
    });
    if (!creatorDetail) {
      await t.rollback();
      return res
        .status(404)
        .json({ status: false, message: "Creator not found" });
    }
    const d = req.body || {};

    if (!creatorDetail.creator_id) {
      await t.rollback();
      return res
        .status(400)
        .json({ status: false, message: "creator_id not found" });
    }
    if (!d.title || !String(d.title).trim()) {
      await t.rollback();
      return res.status(400).json({ status: false, message: "title required" });
    }

    const isPaid = parseBool(d.is_paid);
    const price = Number(d.price || 0);
    if (isPaid && price <= 0) {
      await t.rollback();
      return res.status(400).json({
        status: false,
        message: "valid price required for paid content",
      });
    }

    const isPlaylist = parseBool(d.is_playlist);

    const user = await Users.findOne({ where: { uuid }, raw: true });
    if (!user) {
      await t.rollback();
      return res.status(404).json({ status: false, message: "User not found" });
    }

    const content = await Content.create(
      {
        creator_id: creatorDetail.creator_id,
        user_id: user.user_id,
        uuid,
        title: d.title,
        genre: d.genre || d.category || null,
        tag: d.tag || null,
        description: d.description || "",
        age_restriction: parseBool(d.age_restriction) || false,
        is_playlist: isPlaylist,
        is_paid: isPaid,
        // status: "draft", // if you have column
      },
      { transaction: t }
    );

    let playlistId = null;

    if (isPlaylist) {
      if (d.playlist_id) {
        playlistId = d.playlist_id;

        if (d.bundle_price !== undefined) {
          await Playlist.update(
            { bundle_price: d.bundle_price },
            {
              where: { uuid, playlist_id: playlistId, is_deleted: 0 },
              transaction: t,
            }
          );
        }

        await PlaylistDetails.create(
          {
            playlist_id: playlistId,
            creator_id: creatorDetail.creator_id,
            content_id: content.content_id,
            uuid,
            price,
          },
          { transaction: t }
        );

        await PriceList.create(
          {
            content_id: content.content_id,
            creator_id: creatorDetail.creator_id,
            uuid,
            price,
          },
          { transaction: t }
        );
      } else {
        if (!d.playlist_title || !String(d.playlist_title).trim()) {
          await t.rollback();
          return res.status(400).json({
            status: false,
            message: "playlist_title required when creating new playlist",
          });
        }

        const pl = await Playlist.create(
          {
            creator_id: creatorDetail.creator_id,
            uuid,
            playlist_title: d.playlist_title,
            bundle_price: d.bundle_price || 0,
          },
          { transaction: t }
        );
        playlistId = pl.playlist_id;

        await PlaylistDetails.create(
          {
            playlist_id: playlistId,
            creator_id: creatorDetail.creator_id,
            content_id: content.content_id,
            uuid,
            price,
          },
          { transaction: t }
        );

        await PriceList.create(
          {
            content_id: content.content_id,
            creator_id: creatorDetail.creator_id,
            uuid,
            price,
          },
          { transaction: t }
        );
      }
    } else {
      await PriceList.create(
        {
          content_id: content.content_id,
          creator_id: creatorDetail.creator_id,
          uuid,
          price,
        },
        { transaction: t }
      );
    }

    if (playlistId) {
      await Content.update(
        { playlist_id: playlistId },
        { where: { content_id: content.content_id }, transaction: t }
      );
    }

    await t.commit();

    // IMPORTANT: timestamp should be returned and reused for all init calls
    const timestamp = Date.now();

    return res.json({
      status: true,
      data: {
        content_id: content.content_id,
        playlist_id: playlistId,
        timestamp,
      },
    });
  } catch (e) {
    await t.rollback();
    return res.status(500).json({ status: false, message: e.message });
  }
};
module.exports = exports;
