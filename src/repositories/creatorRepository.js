require("dotenv").config();
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const sequelize = require("../models/index");
const Creators = require("../models/creator/creators");
const Content = require("../models/content/content");
const Playlist = require("../models/playlist/playlist");
const PlaylistDetails = require("../models/playlist/playlist_details");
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
          adult: contentData.adult || false,
          is_playlist: contentData.is_playlist,
          is_paid: contentData.is_paid,
        },
        { transaction: t }
      );
      if (contentData.is_playlist === "true") {
        if (contentData.playlist_id) {
          const updatePlaylist = await Playlist.update(
            { bundle_price: contentData.bundle_price },
            {
              where: {
                uuid: uuid,
                playlist_id: contentData.playlist_id,
                is_deleted: 0,
              },
            }
          );
          const addToPlaylistDetails = await PlaylistDetails.create(
            {
              playlist_id: contentData.playlist_id,
              creator_id: contentData.creator_id,
              content_id: content.content_id,
              uuid: uuid,
              price: contentData.price,
            },
            { transaction: t }
          );

          videoKey = `content/${uuid}/Playlist/${contentData.playlist_id}/${timestamp}${videoExt}`;
          thumbnailKey = `thumbnail/${uuid}/Playlist/${contentData.playlist_id}/${timestamp}${thumbnailExt}`;
          if (teaserFile) {
            const teaserExt = pickExtension(
              teaserFile.mimetype,
              teaserFile.originalname
            );
            teaserKey = `preview/${uuid}/Playlist/${contentData.playlist_id}/${timestamp}${teaserExt}`;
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
        } else {
          const addToPlaylist = await Playlist.create(
            {
              creator_id: contentData.creator_id,
              uuid: uuid,
              playlist_title: contentData.playlist_title,
              bundle_price: contentData.bundle_price,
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

          await PriceList.create(
            {
              content_id: content.content_id,
              creator_id: contentData.creator_id,
              uuid: uuid,
              price: contentData.price,
            },
            { transaction: t }
          );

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
      }

      await PriceList.create(
        {
          content_id: content.content_id,
          creator_id: contentData.creator_id,
          uuid: uuid,
          price: contentData.price,
        },
        { transaction: t }
      );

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
      if (contentData.playlist_id) {
        await Content.update(
          {
            playlist_id: contentData.playlist_id,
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

  async getPlaylistById(playlist_id) {
    try {
      const playlist = await Playlist.findOne({
        where: {
          playlist_id: playlist_id,
          is_deleted: 0,
        },
      });

      if (!playlist) {
        return {
          ok: false,
          code: 404,
          message: "Playlist not found",
        };
      }

      return {
        ok: true,
        data: playlist,
      };
    } catch (error) {
      console.error("Error getting playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to get playlist",
        error: error.message,
      };
    }
  }

  async getPlaylistDetails(uuid, playlist_id) {
    try {
      const query = `select p.playlist_id, p.uuid, cr.first_name, cr.last_name, cr.username,
    p.playlist_title, p.bundle_price,
    pd.content_id, c.title, c.description, 
    c.thumbnail, c.teaser, c.video, pd.price,
    c.views_count, c.likes_count, c.share_count, c.comment_count
    from playlist p
    LEFT JOIN playlist_details pd ON pd.playlist_id = p.playlist_id
    LEFT JOIN content c ON c.content_id = pd.content_id
    LEFT JOIN creator cr ON cr.uuid = p.uuid
    where p.playlist_id = :playlist_id and p.uuid = :uuid and p.is_deleted=0 and cr.is_deleted=0`;

      const results = await sequelize.query(query, {
        replacements: { playlist_id, uuid },
        type: sequelize.QueryTypes.SELECT,
      });

      if (!results || results.length === 0) {
        return {
          ok: true,
          message: "No Playlist found",
          data: [],
        };
      }
      return {
        ok: true,
        message: "Playlist Fetched",
        data: results,
      };
    } catch (error) {
      console.error("Error fetching playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch playlist",
        error: error.message,
      };
    }
  }
}

module.exports = new creatorRepository();
