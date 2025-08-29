require("dotenv").config();
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const sequelize = require("../models/index");
const Creators = require("../models/creator/creators");
const Content = require("../models/content/content");
const Playlist = require("../models/playlist/playlist");
const PlaylistDetails = require("../models/playlist/playlist_details");
const PlaylistList = require("../models/playlist/playlist_list");
const PriceList = require("../models/price/priceList");
const userRepository = require("../repositories/userRepository");
const { Sequelize, QueryTypes, Op } = require("sequelize");
const path = require("path");
const { uploadBufferToS3, publicS3Url } = require("../utils/s3Upload");

const PROFILE_DEFAULT_URL =
  "https://glimz.s3.ap-south-1.amazonaws.com/static/defaults/profile.png";
const PROFILE_BUCKET = process.env.AWS_S3_BUCKET;
const AWS_REGION = process.env.AWS_REGION;

function pickExtension(mimetype, originalName) {
  const extFromName = path.extname(originalName || "").replace(".", "");
  if (extFromName) return `.${extFromName}`;
  if (mimetype === "image/png") return ".png";
  if (mimetype === "image/webp") return ".webp";
  if (mimetype === "image/jpeg" || mimetype === "image/jpg") return ".jpg";
  return ".jpg";
}

class creatorRepository {
  async createCreator(
    uuid,
    first_name,
    last_name,
    email,
    username,
    channel_name,
    channel_link,
    subscribers,
    content_length,
    profileFile
  ) {
    try {
      const result = await userRepository.findUserByUUID(uuid);
      if (!result) {
        return {
          ok: false,
          code: 404,
          message: "User not found for supplied uuid",
        };
      }

      let profile_image_url = PROFILE_DEFAULT_URL;

      if (profileFile && profileFile.buffer && profileFile.size > 0) {
        const ext = pickExtension(
          profileFile.mimetype,
          profileFile.originalname
        );
        const key = `profile/${uuid}${ext}`;

        await uploadBufferToS3({
          bucket: PROFILE_BUCKET,
          key,
          body: profileFile.buffer,
          contentType: profileFile.mimetype || undefined,
        });

        profile_image_url = publicS3Url({
          bucket: PROFILE_BUCKET,
          region: AWS_REGION,
          key,
        });
      }

      const createCreator = await Creators.create({
        user_id: result.user_id,
        uuid: uuid,
        first_name: first_name,
        last_name: last_name,
        email: email,
        username: username,
        mobile_no: result.mobile_no,
        channel_name: channel_name,
        channel_link: channel_link,
        subscribers: subscribers,
        content_length: content_length,
        profile_image: profile_image_url,
      });
      return createCreator;
    } catch (error) {
      console.log(error);
    }
  }

  async getUsername(username) {
    try {
      const result = await Creators.findOne({
        where: {
          username: username,
          is_deleted: 0,
        },
      });
      return result;
    } catch (error) {
      console.log(error);
    }
  }

  async getCreatorDetail(uuid) {
    try {
      const result = await Creators.findOne({
        where: {
          uuid: uuid,
          is_deleted: 0,
        },
      });
      return result;
    } catch (error) {
      console.log(error);
    }
  }

  async getEmail(email) {
    try {
      const result = await Creators.findOne({
        where: {
          email: email,
          is_deleted: 0,
        },
      });
      return result;
    } catch (error) {
      console.log(error);
      return {
        ok: false,
        code: 500,
        message: "Error in repository operation",
        error: error.message,
      };
    }
  }

  async uploadContent(uuid, contentData, videoFile, thumbnailFile, teaserFile) {
    const t = await sequelize.transaction();
    try {
      const timestamp = Date.now();
      const videoExt = pickExtension(
        videoFile.mimetype,
        videoFile.originalname
      );
      const thumbnailExt = pickExtension(
        thumbnailFile.mimetype,
        thumbnailFile.originalname
      );

      // Generate S3 keys based on the new structure
      let videoKey,
        thumbnailKey,
        teaserKey = null;

      videoKey = `content/${uuid}/${timestamp}${videoExt}`;
      thumbnailKey = `thumbnail/${uuid}/${timestamp}${thumbnailExt}`;
      if (teaserFile) {
        const teaserExt = pickExtension(
          teaserFile.mimetype,
          teaserFile.originalname
        );
        teaserKey = `preview/${uuid}/${timestamp}${teaserExt}`;
      }
      // Get the user_id from the creator
      const user = await Users.findOne({
        where: { uuid: uuid },
        raw: true,
      });

      if (!user) {
        throw new Error("User not found");
      }

      const content = await Content.create(
        {
          creator_id: contentData.creator_id,
          user_id: user.user_id,
          uuid: uuid,
          title: contentData.title,
          description: contentData.description,
          // video: publicS3Url(videoKey),
          // thumbnail: publicS3Url(thumbnailKey),
          // teaser: teaserKey
          //   ? publicS3Url(teaserKey)
          //   : publicS3Url(thumbnailKey),
          adult: contentData.adult || false,
          is_playlist: contentData.is_playlist,
          is_paid: contentData.is_paid,
        },
        { transaction: t }
      );

      if (contentData.is_playlist === "true") {
        const addToPlaylist = await Playlist.create(
          {
            creator_id: contentData.creator_id,
            content_id: content.content_id,
            uuid: uuid,
            playlist_title: contentData.playlist_title,
          },
          { transaction: t }
        );
        const addToPlaylistDetails = await PlaylistDetails.create(
          {
            playlist_id: addToPlaylist.playlist_id,
            creator_id: contentData.creator_id,
            content_id: content.content_id,
            uuid: uuid,
            price: contentData.price,
          },
          { transaction: t }
        );
        // const addToPlaylistList = await PlaylistList.create(
        //   {
        //     playlist_id: addToPlaylist.playlist_id,
        //     creator_id: contentData.creator_id,
        //     uuid: uuid,
        //     bundle_price: contentData.bundle_price,
        //   },
        //   { transaction: t }
        // );
        if (contentData.is_paid === "true") {
          const addToPlaylistList = await PlaylistList.create(
            {
              playlist_id: addToPlaylist.playlist_id,
              creator_id: contentData.creator_id,
              uuid: uuid,
              bundle_price: contentData.bundle_price,
            },
            { transaction: t }
          );
          await PriceList.create(
            {
              content_id: content.content_id,
              creator_id: contentData.creator_id,
              uuid: uuid,
              price: contentData.price,
            },
            { transaction: t }
          );
        }
        videoKey = `content/${uuid}/Playlist/${addToPlaylist.playlist_id}/${timestamp}${videoExt}`;
        thumbnailKey = `thumbnail/${uuid}/Playlist/${addToPlaylist.playlist_id}/${timestamp}${thumbnailExt}`;
        if (teaserFile) {
          const teaserExt = pickExtension(
            teaserFile.mimetype,
            teaserFile.originalname
          );
          teaserKey = `preview/${uuid}/Playlist/${addToPlaylist.playlist_id}/${timestamp}${teaserExt}`;
        }
        await uploadBufferToS3({
          bucket: process.env.AWS_S3_BUCKET,
          key: videoKey,
          body: videoFile.buffer,
          contentType: videoFile.mimetype,
        });

        await uploadBufferToS3({
          bucket: process.env.AWS_S3_BUCKET,
          key: thumbnailKey,
          body: thumbnailFile.buffer,
          contentType: thumbnailFile.mimetype,
        });

        if (teaserFile && teaserKey) {
          await uploadBufferToS3({
            bucket: process.env.AWS_S3_BUCKET,
            key: teaserKey,
            body: teaserFile.buffer,
            contentType: teaserFile.mimetype,
          });
        }

        await t.commit();
        await Content.update(
          {
            playlist_id: addToPlaylist.playlist_id,
            video: publicS3Url(videoKey),
            thumbnail: publicS3Url(thumbnailKey),
            teaser: teaserKey
              ? publicS3Url(teaserKey)
              : publicS3Url(thumbnailKey),
          },
          {
            where: {
              content_id: content.content_id,
            },
          }
        );

        const updateContent = await this.getContentById(content.content_id);
        return {
          ok: true,
          data: updateContent.data,
        };
      }
      // Upload files to S3
      if (contentData.is_paid === "true") {
        await PriceList.create(
          {
            content_id: content.content_id,
            creator_id: contentData.creator_id,
            uuid: uuid,
            price: contentData.price,
          },
          { transaction: t }
        );
      }
      await uploadBufferToS3({
        bucket: process.env.AWS_S3_BUCKET,
        key: videoKey,
        body: videoFile.buffer,
        contentType: videoFile.mimetype,
      });

      await uploadBufferToS3({
        bucket: process.env.AWS_S3_BUCKET,
        key: thumbnailKey,
        body: thumbnailFile.buffer,
        contentType: thumbnailFile.mimetype,
      });

      if (teaserFile && teaserKey) {
        await uploadBufferToS3({
          bucket: process.env.AWS_S3_BUCKET,
          key: teaserKey,
          body: teaserFile.buffer,
          contentType: teaserFile.mimetype,
        });
      }

      await t.commit();

      await Content.update(
        {
          video: publicS3Url(videoKey),
          thumbnail: publicS3Url(thumbnailKey),
          teaser: teaserKey
            ? publicS3Url(teaserKey)
            : publicS3Url(thumbnailKey),
        },
        {
          where: {
            content_id: content.content_id,
          },
        }
      );
      const updateContent = await this.getContentById(content.content_id);
      return {
        ok: true,
        data: updateContent.data,
      };
    } catch (error) {
      await t.rollback();
      console.error("Error uploading content:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to upload content",
        error: error.message,
      };
    }
  }

  // Get content by ID
  async getContentById(contentId) {
    try {
      const content = await Content.findOne({
        where: {
          content_id: contentId,
          is_deleted: 0,
        },
      });

      if (!content) {
        return {
          ok: false,
          code: 404,
          message: "Content not found",
        };
      }

      return {
        ok: true,
        data: content,
      };
    } catch (error) {
      console.error("Error getting content:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to get content",
        error: error.message,
      };
    }
  }

  // Get creator's content
  async getCreatorContent(creatorId, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;

      const { count, rows } = await Content.findAndCountAll({
        where: { creator_id: creatorId },
        order: [["created_at", "DESC"]],
        limit: parseInt(limit),
        offset: offset,
        include: [
          {
            model: Playlist,
            as: "playlists",
            attributes: ["playlist_id", "playlist_title"],
          },
        ],
      });

      return {
        ok: true,
        data: {
          content: rows,
          total: count,
          page: parseInt(page),
          totalPages: Math.ceil(count / limit),
        },
      };
    } catch (error) {
      console.error("Error getting creator content:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to get creator content",
        error: error.message,
      };
    }
  }

  // Helper method to get next position in playlist
  async getNextPlaylistPosition(playlistId) {
    const lastItem = await PlaylistDetails.findOne({
      where: { playlist_id: playlistId },
      order: [["position", "DESC"]],
    });
    return lastItem ? lastItem.position + 1 : 1;
  }

  // Create a new playlist
  async createPlaylist(creatorId, uuid, playlistData) {
    const t = await sequelize.transaction();
    try {
      const playlist = await Playlist.create(
        {
          creator_id: creatorId,
          uuid,
          playlist_title: playlistData.title,
          description: playlistData.description,
          is_public: playlistData.is_public ?? true,
          thumbnail_url: playlistData.thumbnail_url || null,
        },
        { transaction: t }
      );

      await PlaylistList.create(
        {
          playlist_id: playlist.playlist_id,
          creator_id: creatorId,
          uuid,
          bundle_price: playlistData.bundle_price || 0,
        },
        { transaction: t }
      );

      await t.commit();
      return { ok: true, data: playlist };
    } catch (error) {
      await t.rollback();
      console.error("Error creating playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to create playlist",
        error: error.message,
      };
    }
  }

  // Add content to playlist
  async addToPlaylist(playlistId, contentId, creatorId, uuid) {
    const t = await sequelize.transaction();
    try {
      const existing = await PlaylistDetails.findOne({
        where: { playlist_id: playlistId, content_id: contentId },
      });

      if (existing) {
        return {
          ok: false,
          code: 400,
          message: "Content already exists in playlist",
        };
      }

      await PlaylistDetails.create(
        {
          playlist_id: playlistId,
          content_id: contentId,
          creator_id: creatorId,
          uuid,
          position: await this.getNextPlaylistPosition(playlistId),
        },
        { transaction: t }
      );

      await t.commit();
      return { ok: true, message: "Content added to playlist successfully" };
    } catch (error) {
      await t.rollback();
      console.error("Error adding to playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to add content to playlist",
        error: error.message,
      };
    }
  }

  // Get playlist details with content
  async getPlaylistDetails(playlistId, creatorId) {
    try {
      const playlist = await Playlist.findOne({
        where: {
          playlist_id: playlistId,
          creator_id: creatorId,
          is_deleted: 0,
        },
        include: [
          {
            model: PlaylistDetails,
            as: "contents",
            include: [
              {
                model: Content,
                as: "content",
                attributes: [
                  "content_id",
                  "title",
                  "description",
                  "thumbnail_url",
                  "duration",
                ],
              },
            ],
            order: [["position", "ASC"]],
          },
        ],
      });

      return playlist
        ? { ok: true, data: playlist }
        : { ok: false, code: 404, message: "Playlist not found" };
    } catch (error) {
      console.error("Error getting playlist details:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to get playlist details",
        error: error.message,
      };
    }
  }

  // Get creator's playlists
  async getCreatorPlaylists(creatorId, page = 1, limit = 10) {
    try {
      const offset = (page - 1) * limit;
      const { count, rows } = await Playlist.findAndCountAll({
        where: { creator_id: creatorId, is_deleted: 0 },
        include: [
          {
            model: PlaylistDetails,
            as: "contents",
            attributes: [],
            required: false,
          },
          { model: PlaylistList, as: "list", attributes: ["bundle_price"] },
        ],
        attributes: {
          include: [
            [
              sequelize.fn("COUNT", sequelize.col("contents.content_id")),
              "content_count",
            ],
          ],
        },
        group: ["playlist.playlist_id"],
        order: [["created_at", "DESC"]],
        limit: parseInt(limit),
        offset: offset,
        subQuery: false,
      });

      return {
        ok: true,
        data: {
          playlists: rows,
          total: count.length,
          page: parseInt(page),
          totalPages: Math.ceil(count.length / limit),
        },
      };
    } catch (error) {
      console.error("Error getting creator playlists:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to get playlists",
        error: error.message,
      };
    }
  }

  // Update playlist
  async updatePlaylist(playlistId, creatorId, updateData) {
    const t = await sequelize.transaction();
    try {
      const [updated] = await Playlist.update(updateData, {
        where: { playlist_id: playlistId, creator_id: creatorId },
        transaction: t,
      });

      if (!updated)
        return {
          ok: false,
          code: 404,
          message: "Playlist not found or update failed",
        };

      if (updateData.bundle_price !== undefined) {
        await PlaylistList.update(
          { bundle_price: updateData.bundle_price },
          {
            where: { playlist_id: playlistId, creator_id: creatorId },
            transaction: t,
          }
        );
      }

      await t.commit();
      return { ok: true, message: "Playlist updated successfully" };
    } catch (error) {
      await t.rollback();
      console.error("Error updating playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to update playlist",
        error: error.message,
      };
    }
  }

  // Delete playlist (soft delete)
  async deletePlaylist(playlistId, creatorId) {
    const t = await sequelize.transaction();
    try {
      const [updated] = await Playlist.update(
        { is_deleted: 1 },
        {
          where: { playlist_id: playlistId, creator_id: creatorId },
          transaction: t,
        }
      );

      if (!updated)
        return { ok: false, code: 404, message: "Playlist not found" };

      await t.commit();
      return { ok: true, message: "Playlist deleted successfully" };
    } catch (error) {
      await t.rollback();
      console.error("Error deleting playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to delete playlist",
        error: error.message,
      };
    }
  }

  // Reorder playlist items
  async reorderPlaylist(playlistId, creatorId, newOrder) {
    const t = await sequelize.transaction();
    try {
      await Promise.all(
        newOrder.map((item, index) =>
          PlaylistDetails.update(
            { position: index + 1 },
            {
              where: {
                playlist_id: playlistId,
                content_id: item.content_id,
                creator_id: creatorId,
              },
              transaction: t,
            }
          )
        )
      );

      await t.commit();
      return { ok: true, message: "Playlist reordered successfully" };
    } catch (error) {
      await t.rollback();
      console.error("Error reordering playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to reorder playlist",
        error: error.message,
      };
    }
  }
}

module.exports = new creatorRepository();
