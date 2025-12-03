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
const fs = require("fs");
const path = require("path");
const { uploadLocalFileMultipart } = require("../utils/s3Upload");
const fsPromises = require("fs/promises");

const {
  upload,
  publicS3Url,
  publicS3UrlThumbnail,
  publicS3UrlProfile,
} = require("../utils/uploader");

const PROFILE_DEFAULT_URL =
  "https://glimz-input.s3.ap-south-1.amazonaws.com/static/defaults/profile.png";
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

async function cleanupTempFiles(...files) {
  for (const f of files.filter(Boolean)) {
    if (f.path) await fsPromises.unlink(f.path).catch(() => {});
  }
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
      console.log(result);
      if (!result) {
        return {
          ok: false,
          code: 404,
          message: "User not found for supplied uuid",
        };
      }

      let profile_image_url = PROFILE_DEFAULT_URL;

      if (profileFile && profileFile.size > 0) {
        const ext = pickExtension(
          profileFile.mimetype,
          profileFile.originalname
        );
        const key = `profile/${uuid}${ext}`;

        await uploadLocalFileMultipart({
          bucket: process.env.AWS_S3_BUCKET,
          key: key,
          localPath: profileFile.path, // ⬅️ from multer.diskStorage
          contentType: profileFile.mimetype,
          metadata: {
            "owner-id": uuid,
          },
          partSize: 5 * 1024 * 1024,
          concurrency: 1, // or 2 on bigger instances
        });

        profile_image_url = publicS3UrlProfile(key);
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
      const result = await Users.findOne({
        where: {
          username: username,
        },
      });
      return result;
    } catch (error) {
      console.log(error);
    }
  }

  async getCreatorIdUsingContentId(contentId) {
    try {
      const result = await Content.findOne({
        where: {
          content_id: contentId,
          is_deleted: 0,
        },
        attributes: ["creator_id"],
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
      const result = await Users.findOne({
        where: {
          email: email,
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

  async updateCreator(uuid, updateData) {
    const t = await sequelize.transaction();
    try {
      const [affectedCount] = await Creators.update(updateData, {
        where: {
          uuid: uuid,
          is_deleted: 0,
        },
        transaction: t,
      });

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Creator not found or no changes were made.",
        };
      }

      const updatedCreator = await this.getCreatorDetail(uuid);
      await t.commit();

      return {
        ok: true,
        data: updatedCreator,
      };
    } catch (error) {
      await t.rollback();
      console.error("Error updating creator:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to update creator",
        error: error.message,
      };
    }
  }

  // async deleteCreator(uuid) {
  //   const t = await sequelize.transaction();
  //   try {
  //     const creator = await this.getCreatorDetail(uuid);
  //     if (!creator) {
  //       await t.rollback();
  //       return {
  //         ok: false,
  //         code: 404,
  //         message: "Creator not found.",
  //       };
  //     }

  //     // Soft delete the creator
  //     const [affectedCount] = await Creators.update(
  //       { is_deleted: 1 },
  //       {
  //         where: {
  //           uuid: uuid,
  //           is_deleted: 0,
  //         },
  //         transaction: t,
  //       }
  //     );

  //     if (affectedCount === 0) {
  //       await t.rollback();
  //       return {
  //         ok: false,
  //         code: 404,
  //         message: "Creator not found or already deleted.",
  //       };
  //     }

  //     // Soft delete the user
  //     await userRepository.userSoftDelete(creator.mobile_no, uuid);

  //     await t.commit();
  //     return { ok: true, message: "Creator account deleted successfully." };
  //   } catch (error) {
  //     await t.rollback();
  //     console.error("Error deleting creator:", error);
  //     return {
  //       ok: false,
  //       code: 500,
  //       message: "Failed to delete creator account.",
  //       error: error.message,
  //     };
  //   }
  // }

  async getCreatorWatchHours(creatorId) {
    try {
      const query = `
        SELECT
          c.content_id,
          c.title,
          SUM(wh.total_duration_watched) AS total_watch_hours_in_seconds
        FROM content c
        JOIN watch_history wh ON c.content_id = wh.content_id
        WHERE c.creator_id = :creatorId AND c.is_deleted = 0
        GROUP BY c.content_id, c.title
        ORDER BY total_watch_hours_in_seconds DESC;
      `;

      const individualContentHours = await sequelize.query(query, {
        replacements: { creatorId },
        type: QueryTypes.SELECT,
      });

      const totalWatchHours = individualContentHours.reduce(
        (acc, content) =>
          acc + parseFloat(content.total_watch_hours_in_seconds),
        0
      );

      return {
        ok: true,
        data: {
          total_watch_hours: totalWatchHours / 3600, // convert to hours
          total_watch_hours_in_seconds: totalWatchHours,
          individual_content_hours: individualContentHours.map((content) => ({
            ...content,
            total_watch_hours:
              parseFloat(content.total_watch_hours_in_seconds) / 3600,
          })),
        },
      };
    } catch (error) {
      console.error("Error fetching creator watch hours:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch creator watch hours",
        error: error.message,
      };
    }
  }

  async deleteContent(creatorId, contentId) {
    const t = await sequelize.transaction();
    try {
      const [affectedCount] = await Content.update(
        { is_deleted: 1 },
        {
          where: {
            content_id: contentId,
            creator_id: creatorId,
            is_deleted: 0,
          },
          transaction: t,
        }
      );

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message:
            "Content not found or you do not have permission to delete it.",
        };
      }

      await t.commit();
      return { ok: true, message: "Content deleted successfully." };
    } catch (error) {
      await t.rollback();
      console.error("Error deleting content:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to delete content",
        error: error.message,
      };
    }
  }

  async uploadContent(
    uuid,
    contentData,
    videoFile,
    thumbnailFile,
    teaserFile,
    options = {}
  ) {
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
        teaserKey = `teaser/${uuid}/${timestamp}${teaserExt}`;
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
          age_restriction: contentData.age_restriction || false,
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
            teaserKey = `teaser/${uuid}/Playlist/${contentData.playlist_id}/${timestamp}${teaserExt}`;
          }

          // await upload({
          //   bucket: process.env.AWS_S3_BUCKET,
          //   key: videoKey,
          //   body: videoFile.buffer,
          //   contentType: videoFile.mimetype,
          //   contentId: content.content_id,
          //   uuid: uuid,
          // });
          await uploadLocalFileMultipart({
            bucket: process.env.AWS_S3_BUCKET,
            key: videoKey,
            localPath: videoFile.path, // ⬅️ from multer.diskStorage
            contentType: videoFile.mimetype,
            metadata: {
              "content-id": String(content.content_id),
              "owner-id": uuid,
            },
            partSize: 5 * 1024 * 1024,
            concurrency: 1, // or 2 on bigger instances
          });

          // await upload({
          //   bucket: process.env.AWS_S3_BUCKET,
          //   key: thumbnailKey,
          //   body: thumbnailFile.buffer,
          //   contentType: thumbnailFile.mimetype,
          //   contentId: content.content_id,
          //   uuid: uuid,
          // });

          await uploadLocalFileMultipart({
            bucket: process.env.AWS_S3_BUCKET,
            key: thumbnailKey,
            localPath: thumbnailFile.path,
            contentType: thumbnailFile.mimetype,
            metadata: {
              "content-id": String(content.content_id),
              "owner-id": uuid,
            },
            partSize: 5 * 1024 * 1024,
            concurrency: 1,
          });

          if (teaserFile && teaserKey) {
            // await upload({
            //   bucket: process.env.AWS_S3_BUCKET,
            //   key: teaserKey,
            //   body: teaserFile.buffer,
            //   contentType: teaserFile.mimetype,
            //   contentId: content.content_id,
            //   uuid: uuid,
            // });

            await uploadLocalFileMultipart({
              bucket: process.env.AWS_S3_BUCKET,
              key: teaserKey,
              localPath: teaserFile.path,
              contentType: teaserFile.mimetype,
              metadata: {
                "content-id": String(content.content_id),
                "owner-id": uuid,
              },
              partSize: 5 * 1024 * 1024,
              concurrency: 1,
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
            teaserKey = `teaser/${uuid}/Playlist/${addToPlaylist.playlist_id}/${timestamp}${teaserExt}`;
          }

          // await upload({
          //   bucket: process.env.AWS_S3_BUCKET,
          //   key: videoKey,
          //   body: videoFile.buffer,
          //   contentType: videoFile.mimetype,
          //   contentId: content.content_id,
          //   uuid: uuid,
          // });

          // await upload({
          //   bucket: process.env.AWS_S3_BUCKET,
          //   key: thumbnailKey,
          //   body: thumbnailFile.buffer,
          //   contentType: thumbnailFile.mimetype,
          //   contentId: content.content_id,
          //   uuid: uuid,
          // });

          await uploadLocalFileMultipart({
            bucket: process.env.AWS_S3_BUCKET,
            key: videoKey,
            localPath: videoFile.path, // ⬅️ from multer.diskStorage
            contentType: videoFile.mimetype,
            metadata: {
              "content-id": String(content.content_id),
              "owner-id": uuid,
            },
            partSize: 5 * 1024 * 1024,
            concurrency: 1, // or 2 on bigger instances
          });

          await uploadLocalFileMultipart({
            bucket: process.env.AWS_S3_BUCKET,
            key: thumbnailKey,
            localPath: thumbnailFile.path,
            contentType: thumbnailFile.mimetype,
            metadata: {
              "content-id": String(content.content_id),
              "owner-id": uuid,
            },
            partSize: 5 * 1024 * 1024,
            concurrency: 1,
          });

          if (teaserFile && teaserKey) {
            // await upload({
            //   bucket: process.env.AWS_S3_BUCKET,
            //   key: teaserKey,
            //   body: teaserFile.buffer,
            //   contentType: teaserFile.mimetype,
            //   contentId: content.content_id,
            //   uuid: uuid,
            // });

            await uploadLocalFileMultipart({
              bucket: process.env.AWS_S3_BUCKET,
              key: teaserKey,
              localPath: teaserFile.path,
              contentType: teaserFile.mimetype,
              metadata: {
                "content-id": String(content.content_id),
                "owner-id": uuid,
              },
              partSize: 5 * 1024 * 1024,
              concurrency: 1,
            });
          }

          await t.commit();

          await Content.update(
            {
              playlist_id: addToPlaylist.playlist_id,
              // video: publicS3Url(videoKey),
              thumbnail: {
                url: publicS3UrlThumbnail(thumbnailKey),
                key: thumbnailKey, // optional extra fields
                // width: 1280, height: 720,  // if you have them
              },
              // teaser: teaserKey
              //   ? publicS3Url(teaserKey)
              //   : publicS3UrlThumbnail(thumbnailKey),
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

      // await upload({
      //   bucket: process.env.AWS_S3_BUCKET,
      //   key: videoKey,
      //   body: videoFile.buffer,
      //   contentType: videoFile.mimetype,
      //   contentId: content.content_id,
      //   uuid: uuid,
      // });

      // await upload({
      //   bucket: process.env.AWS_S3_BUCKET,
      //   key: thumbnailKey,
      //   body: thumbnailFile.buffer,
      //   contentType: thumbnailFile.mimetype,
      //   contentId: content.content_id,
      //   uuid: uuid,
      // });

      await uploadLocalFileMultipart({
        bucket: process.env.AWS_S3_BUCKET,
        key: videoKey,
        localPath: videoFile.path, // ⬅️ from multer.diskStorage
        contentType: videoFile.mimetype,
        metadata: {
          "content-id": String(content.content_id),
          "owner-id": uuid,
        },
        partSize: 5 * 1024 * 1024,
        concurrency: 1, // or 2 on bigger instances
      });

      await uploadLocalFileMultipart({
        bucket: process.env.AWS_S3_BUCKET,
        key: thumbnailKey,
        localPath: thumbnailFile.path,
        contentType: thumbnailFile.mimetype,
        metadata: {
          "content-id": String(content.content_id),
          "owner-id": uuid,
        },
        partSize: 5 * 1024 * 1024,
        concurrency: 1,
      });

      if (teaserFile && teaserKey) {
        // await upload({
        //   bucket: process.env.AWS_S3_BUCKET,
        //   key: teaserKey,
        //   body: teaserFile.buffer,
        //   contentType: teaserFile.mimetype,
        //   contentId: content.content_id,
        //   uuid: uuid,
        // });

        await uploadLocalFileMultipart({
          bucket: process.env.AWS_S3_BUCKET,
          key: teaserKey,
          localPath: teaserFile.path,
          contentType: teaserFile.mimetype,
          metadata: {
            "content-id": String(content.content_id),
            "owner-id": uuid,
          },
          partSize: 5 * 1024 * 1024,
          concurrency: 1,
        });
      }

      await t.commit();
      if (contentData.playlist_id) {
        await Content.update(
          {
            playlist_id: contentData.playlist_id,
            // video: publicS3Url(videoKey),
            thumbnail: {
              url: publicS3UrlThumbnail(thumbnailKey),
              key: thumbnailKey, // optional extra fields
              // width: 1280, height: 720,  // if you have them
            },
            // teaser: teaserKey
            //   ? publicS3Url(teaserKey)
            //   : publicS3UrlThumbnail(thumbnailKey),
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
      console.log(content.content_id);
      console.log("Video: ", publicS3Url(videoKey));
      try {
        const updateResult = await Content.update(
          {
            // video: publicS3Url(videoKey),
            thumbnail: {
              url: publicS3UrlThumbnail(thumbnailKey),
              key: thumbnailKey, // optional extra fields
              // width: 1280, height: 720,  // if you have them
            },
            // teaser: teaserKey
            //   ? publicS3Url(teaserKey)
            //   : publicS3UrlThumbnail(thumbnailKey),
          },
          {
            where: {
              content_id: content.content_id,
            },
          }
        );
        console.log(updateResult);
      } catch (error) {
        console.log("Error:", error);
      }

      const updateContent = await this.getContentById(content.content_id);
      await cleanupTempFiles(videoFile, thumbnailFile, teaserFile);
      return {
        ok: true,
        data: updateContent.data,
      };
    } catch (error) {
      await t.rollback();
      await cleanupTempFiles(videoFile, thumbnailFile, teaserFile);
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

  async getAllContent(page = 1, limit = 10) {
    const offset = (page - 1) * limit;

    const countQuery = `select COUNT(*) as total
    from content c
    left join creator cr on cr.creator_id = c.creator_id
    where c.is_deleted = 0 and cr.is_deleted=0 and c.status='processed'`;

    const query = `SELECT 
                  c.creator_id,
                  c.user_id,
                  c.uuid,
                  TRIM(CONCAT_WS(' ', cr.first_name, cr.last_name)) AS creator_name,
                  cr.username,
                  cr.profile_image,
                  c.content_id, 
                  c.title,
                  c.description,
                  c.thumbnail,
                  c.teaser,
                  c.video,
                  c.is_paid,
                  c.playlist_id,
                  c.views_count,
                  c.likes_count,
                  c.share_count,
                  c.comment_count,
                  p.price,
                  c.created_at,

                  -- JSON array of comments
                  COALESCE(comments.comments_json, '[]'::json) AS comments,

                  -- Save count from wishlist_details
                  COALESCE(wish.save_count, 0) AS save_count

                FROM content c
                LEFT JOIN creator cr 
                  ON cr.creator_id = c.creator_id
                LEFT JOIN price_lists p 
                  ON p.content_id = c.content_id

                -- Aggregate comments per content
                LEFT JOIN LATERAL (
                  SELECT 
                    json_agg(
                      json_build_object(
                        'comment_id', cm.comment_id,
                        'user_id',    cm.user_id,
                        'comment',    cm.comment,
                        'created_at', cm.created_at
                      ) ORDER BY cm.created_at DESC
                    ) AS comments_json
                  FROM comments cm
                  WHERE cm.content_id = c.content_id
                    -- AND cm.is_deleted = 0   -- if you have such a column
                ) AS comments ON TRUE

                -- Aggregate wishlist saves per content
                LEFT JOIN (
                  SELECT 
                    wd.content_id,
                    COUNT(*) AS save_count
                  FROM wishlist_details wd
                  -- WHERE wd.is_deleted = 0    -- if applicable
                  GROUP BY wd.content_id
                ) AS wish
                  ON wish.content_id = c.content_id

                WHERE 
                  c.is_deleted = 0 
                  AND cr.is_deleted = 0 
                  AND c.status = 'processed'
                ORDER BY 
                  c.created_at DESC
    LIMIT :limit OFFSET :offset`;

    try {
      const countResult = await sequelize.query(countQuery, {
        type: sequelize.QueryTypes.SELECT,
      });
      const total = parseInt(countResult[0]?.total) || 0;

      const results = await sequelize.query(query, {
        replacements: { limit: parseInt(limit), offset: parseInt(offset) },
        type: sequelize.QueryTypes.SELECT,
      });

      return {
        ok: true,
        message: "Content Fetched",
        data: results,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      console.error("Error fetching content:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch content",
        error: error.message,
      };
    }
  }
  /**
   * Get content statistics (likes, comments, views)
   * @param {string|number} contentId - The ID of the content
   * @returns {Promise<Object>} Content statistics
   */
  async getContentStats(contentId) {
    try {
      // Get likes count
      const likesResult = await sequelize.query(
        `SELECT COUNT(*) as count FROM content_likes WHERE content_id = :contentId`,
        {
          replacements: { contentId },
          type: QueryTypes.SELECT,
        }
      );

      // Get comments count
      const commentsResult = await sequelize.query(
        `SELECT COUNT(*) as count FROM content_comments WHERE content_id = :contentId AND is_deleted = 0`,
        {
          replacements: { contentId },
          type: QueryTypes.SELECT,
        }
      );

      // Get view count (if you have a views table)
      const viewsResult = await sequelize.query(
        `SELECT COUNT(DISTINCT user_id) as count FROM content_views WHERE content_id = :contentId`,
        {
          replacements: { contentId },
          type: QueryTypes.SELECT,
        }
      );

      return {
        likes: parseInt(likesResult[0]?.count) || 0,
        comments: parseInt(commentsResult[0]?.count) || 0,
        views: parseInt(viewsResult[0]?.count) || 0,
      };
    } catch (error) {
      console.error("Error getting content stats:", error);
      return { likes: 0, comments: 0, views: 0 };
    }
  }

  /**
   * Get content list with pagination, filtering, and sorting
   * @param {Object} options - Query options
   * @param {number} [options.page=1] - Page number
   * @param {number} [options.limit=10] - Items per page
   * @param {string} [options.sortBy='created_at'] - Field to sort by
   * @param {string} [options.sortOrder='DESC'] - Sort order (ASC/DESC)
   * @param {string} [options.creatorId] - Filter by creator ID
   * @param {boolean} [options.isPaid] - Filter by paid/free content
   * @param {boolean} [options.adult] - Filter adult content
   * @param {string} [options.search] - Search term for title/description
   * @returns {Promise<Object>} Paginated content list
   */
  async getContentList({
    page = 1,
    limit = 10,
    sortBy = "created_at",
    sortOrder = "DESC",
    creatorId,
  } = {}) {
    try {
      const offset = (page - 1) * limit;
      const validSortColumns = [
        "created_at",
        "title",
        "views_count",
        "likes_count",
      ];
      const safeSortBy = validSortColumns.includes(sortBy)
        ? sortBy
        : "created_at";
      const safeSortOrder = sortOrder.toUpperCase() === "ASC" ? "ASC" : "DESC";

      const countQuery = `
      SELECT COUNT(*) as total from content where creator_id = :creatorId and is_deleted = 0;
      `;

      const query = `
      SELECT * from content 
      where creator_id = :creatorId and is_deleted = 0
      ORDER BY ${safeSortBy} ${safeSortOrder}
      LIMIT :limit OFFSET :offset;
      `;

      const countResult = await sequelize.query(countQuery, {
        replacements: { creatorId },
        type: QueryTypes.SELECT,
      });
      const total = parseInt(countResult[0]?.total) || 0;

      const data = await sequelize.query(query, {
        replacements: {
          creatorId,
          limit: parseInt(limit),
          offset: parseInt(offset),
        },
        type: QueryTypes.SELECT,
      });

      return {
        ok: true,
        data,
        total,
      };
    } catch (error) {
      console.error("Error in getContentList:", error);
      return {
        ok: false,
        code: 500,
        message: "Error fetching content list",
        error: error.message,
      };
    }
  }

  async getPlaylistById(playlist_id) {
    const query = `SELECT
    p.playlist_id,
    p.creator_id,
    p.uuid,
    p.playlist_title,
    p.bundle_price,
    p.is_deleted,
    p.created_at,
    p.updated_at,
    CONCAT(cr.first_name, ' ', cr.last_name) AS full_name,
    cr.username,
    COALESCE(
      json_agg(
        json_build_object(
          'content_id',      c.content_id,
          'title',           c.title,
          'description',     c.description,
          'thumbnail',       c.thumbnail,
          'teaser',          c.teaser,
          'video',           c.video,
          'age_restriction', c.age_restriction,
          'views_count',     c.views_count,
          'likes_count',     c.likes_count,
          'comment_count',   c.comment_count,
          'share_count',     c.share_count,
          'price',           pl.price
        )
      ) FILTER (WHERE c.content_id IS NOT NULL),
      '[]'::json
    ) AS videos
  FROM playlist              AS p
  JOIN creator               AS cr ON cr.creator_id = p.creator_id AND cr.is_deleted = 0
  LEFT JOIN playlist_details AS pd ON pd.playlist_id = p.playlist_id AND pd.is_deleted = 0
  LEFT JOIN content          AS c  ON c.content_id   = pd.content_id AND c.is_deleted  = 0
  LEFT JOIN LATERAL (
    SELECT price
    FROM price_lists
    WHERE content_id = pd.content_id
    ORDER BY created_at DESC
    LIMIT 1
  ) AS pl ON TRUE
  WHERE p.is_deleted = 0
    AND p.playlist_id = :playlist_id
  GROUP BY
    p.playlist_id, p.creator_id, p.uuid, p.playlist_title, p.bundle_price,
    p.is_deleted, p.created_at, p.updated_at, cr.first_name, cr.last_name, cr.username;`;
    try {
      const playlist = await sequelize.query(query, {
        replacements: { playlist_id },
        type: sequelize.QueryTypes.SELECT,
      });
      if (!playlist || playlist.length === 0) {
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

  /**
   * Create a new playlist
   * @param {Object} data - Playlist data
   * @param {string} data.creator_id - Creator ID
   * @param {string} data.uuid - User UUID
   * @param {string} data.playlist_title - Playlist title
   * @param {number} data.bundle_price - Bundle price
   * @param {string} [data.description] - Playlist description
   * @returns {Promise<Object>} Created playlist
   */
  async createPlaylist({ uuid, playlist_title, bundle_price }) {
    const { creator_id } = await this.getCreatorDetail(uuid);
    const t = await sequelize.transaction();
    try {
      const playlist = await Playlist.create(
        {
          creator_id,
          uuid,
          playlist_title,
          bundle_price,
        },
        { transaction: t }
      );

      await t.commit();

      return {
        ok: true,
        data: playlist,
      };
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

  /**
   * Get all playlists for a creator
   * @param {Object} options - Query options
   * @param {string} options.creator_id - Creator ID
   * @param {number} [options.page=1] - Page number
   * @param {number} [options.limit=10] - Items per page
   * @returns {Promise<Object>} Paginated playlists
   */
  async getCreatorPlaylists(creator_id, page = 1, limit = 10) {
    const offset = (page - 1) * limit;

    const countQuery = `
    SELECT COUNT(*) as total
    FROM playlist p
    WHERE p.is_deleted = 0 AND p.creator_id = :creator_id
    `;

    const query = `WITH per_playlist AS (
    SELECT
      p.creator_id,
      p.playlist_id,
      p.playlist_title,
      p.bundle_price,
      p.created_at,
      COUNT(pd.content_id)            AS no_of_videos,
      COALESCE(SUM(pd.price), 0)      AS total_price
    FROM playlist p
    LEFT JOIN playlist_details pd
      ON pd.playlist_id = p.playlist_id
    AND pd.is_deleted = 0
    WHERE p.is_deleted = 0
      AND p.creator_id = :creator_id
    GROUP BY
      p.creator_id, p.playlist_id, p.playlist_title, p.bundle_price, p.created_at
    ORDER BY p.created_at DESC
    LIMIT :limit OFFSET :offset
  )
  SELECT
    c.creator_id,
    CONCAT(c.first_name, ' ', c.last_name) AS full_name,
    c.username,
    COALESCE(
      json_agg(
        json_build_object(
          'playlist_id',    pl.playlist_id,
          'playlist_title', pl.playlist_title,
          'no_of_videos',   pl.no_of_videos,
          'total_price',    pl.total_price,
          'bundle_price',   pl.bundle_price
        )
        ORDER BY pl.playlist_id
      ),
      '[]'::json
    ) AS playlists
  FROM creator c
  JOIN per_playlist pl ON pl.creator_id = c.creator_id
  WHERE c.is_deleted = 0
    AND c.creator_id = :creator_id
  GROUP BY c.creator_id, c.first_name, c.last_name, c.username;
  `;
    try {
      const countResult = await sequelize.query(countQuery, {
        replacements: { creator_id },
        type: sequelize.QueryTypes.SELECT,
      });
      const total = parseInt(countResult[0]?.total) || 0;

      const results = await sequelize.query(query, {
        replacements: {
          creator_id,
          limit: parseInt(limit),
          offset: parseInt(offset),
        },
        type: sequelize.QueryTypes.SELECT,
      });

      return {
        ok: true,
        data: results,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      console.error("Error getting creator playlists:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch playlists",
        error: error.message,
      };
    }
  }

  /**
   * Update a playlist
   * @param {Object} params - Update parameters
   * @param {string|number} params.playlistId - Playlist ID
   * @param {string} params.creator_id - Creator ID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} Updated playlist
   */
  async updatePlaylist({ playlistId, uuid, updates }) {
    const t = await sequelize.transaction();
    try {
      const [affectedCount] = await Playlist.update(updates, {
        where: {
          playlist_id: playlistId,
          uuid,
          is_deleted: 0,
        },
        returning: true,
        transaction: t,
      });

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Playlist not found or not owned by creator",
        };
      }

      const updatedPlaylist = await Playlist.findByPk(playlistId, {
        transaction: t,
      });
      await t.commit();

      return {
        ok: true,
        data: updatedPlaylist,
      };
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

  /**
   * Delete a playlist (soft delete)
   * @param {string|number} playlistId - Playlist ID
   * @param {string} creator_id - Creator ID
   * @returns {Promise<Object>} Result of the operation
   */
  async deletePlaylist(playlistId, uuid) {
    const { creator_id } = await this.getCreatorDetail(uuid);
    const t = await sequelize.transaction();
    try {
      const [affectedCount] = await Playlist.update(
        { is_deleted: 1 },
        {
          where: {
            playlist_id: playlistId,
            creator_id,
            is_deleted: 0,
          },
          transaction: t,
        }
      );

      if (affectedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Playlist not found or not owned by creator",
        };
      }

      await t.commit();
      return { ok: true };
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

  /**
   * Add content to a playlist
   * @param {Object} params - Add content parameters
   * @param {string|number} params.playlistId - Playlist ID
   * @param {string|number} params.contentId - Content ID
   * @param {string} params.creator_id - Creator ID
   * @param {number} [params.price=0] - Price for the content in the playlist
   * @returns {Promise<Object>} Result of the operation
   */
  async addContentToPlaylist({ playlistId, contentId, uuid, price = 0 }) {
    const { creator_id } = await this.getCreatorDetail(uuid);
    const t = await sequelize.transaction();
    try {
      // Verify playlist exists and is owned by creator
      const playlist = await Playlist.findOne({
        where: {
          playlist_id: playlistId,
          creator_id,
          is_deleted: 0,
        },
        transaction: t,
      });

      if (!playlist) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Playlist not found or not owned by creator",
        };
      }

      // Check if content exists
      const content = await Content.findOne({
        where: {
          content_id: contentId,
          is_deleted: 0,
        },
        transaction: t,
      });

      if (!content) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Content not found",
        };
      }

      // Check if content is already in playlist
      const existing = await PlaylistDetails.findOne({
        where: {
          playlist_id: playlistId,
          content_id: contentId,
        },
        transaction: t,
      });

      if (existing) {
        await t.rollback();
        return {
          ok: false,
          code: 409,
          message: "Content already exists in playlist",
        };
      }

      // Add to playlist
      const playlistDetail = await PlaylistDetails.create(
        {
          playlist_id: playlistId,
          content_id: contentId,
          creator_id,
          uuid: uuid,
          price: parseFloat(price) || 0,
        },
        { transaction: t }
      );
      const updatedContent = await Content.update(
        {
          playlist_id: playlistId,
          is_playlist: true,
        },
        {
          where: {
            content_id: contentId,
          },
          transaction: t,
        }
      );

      await t.commit();
      return {
        ok: true,
        data: playlistDetail,
      };
    } catch (error) {
      await t.rollback();
      console.error("Error adding content to playlist:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to add content to playlist",
        error: error.message,
      };
    }
  }

  /**
   * Reorder items in a playlist
   * @param {Object} params - Reorder parameters
   * @param {string|number} params.playlistId - Playlist ID
   * @param {string} params.creator_id - Creator ID
   * @param {Array<string|number>} contentIds - Array of content IDs in the new order
   * @returns {Promise<Object>} Result of the operation
   */
  async reorderPlaylist({ playlistId, contentIds, uuid }) {
    const t = await sequelize.transaction();
    try {
      // Verify playlist exists and is owned by creator
      const playlist = await Playlist.findOne({
        where: {
          playlist_id: playlistId,
          uuid,
          is_deleted: 0,
        },
        transaction: t,
      });

      if (!playlist) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Playlist not found or not owned by creator",
        };
      }

      // Get current playlist items
      const currentItems = await PlaylistDetails.findAll({
        where: {
          playlist_id: playlistId,
        },
        transaction: t,
      });

      // Verify all content IDs exist in the playlist
      const currentContentIds = currentItems.map((item) =>
        item.content_id.toString()
      );
      const newContentIds = contentIds.map((id) => id.toString());

      // Check if all new content IDs exist in current playlist
      const allExist = newContentIds.every((id) =>
        currentContentIds.includes(id)
      );
      if (!allExist) {
        await t.rollback();
        return {
          ok: false,
          code: 400,
          message: "One or more content IDs do not exist in the playlist",
        };
      }

      // Update the sort order
      await Promise.all(
        newContentIds.map(async (contentId, index) => {
          await PlaylistDetails.update(
            { sort_order: index + 1 },
            {
              where: {
                playlist_id: playlistId,
                content_id: contentId,
              },
              transaction: t,
            }
          );
        })
      );

      await t.commit();
      return {
        ok: true,
        message: "Playlist reordered successfully",
      };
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

  async getCreatorDetailById(creator_id) {
    const query = `
      WITH videos AS (
    SELECT
      c.creator_id,
      COUNT(ct.content_id) AS videos_count,
      COALESCE(
        JSONB_AGG(
          JSONB_BUILD_OBJECT(
            'content_id',     ct.content_id,
            'title',          ct.title,
            'description',    ct.description,
            'thumbnail',      ct.thumbnail,
            'teaser',         ct.teaser,
            'video',          ct.video,
            'age_restriction',ct.age_restriction,
            'is_paid',        ct.is_paid,
            'genre',          ct.genre,
            'views_count',    ct.views_count,
            'likes_count',    ct.likes_count,
            'share_count',    ct.share_count,
            'comment_count',  ct.comment_count,
            'status',         ct.status,
            'created_at',     ct.created_at,
            'updated_at',     ct.updated_at,
            -- latest price for this content (if multiple price_list entries exist)
            'price',          COALESCE(pl.price, 0)
          )
          ORDER BY ct.content_id
        ),
        '[]'::jsonb
      ) AS videos
    FROM creator c
    JOIN content ct
      ON ct.creator_id = c.creator_id
    AND ct.is_deleted = 0
    -- pick the latest price row per content (if any)
    LEFT JOIN LATERAL (
      SELECT pr.price
      FROM price_lists pr
      WHERE pr.content_id = ct.content_id
        AND pr.creator_id = c.creator_id
      ORDER BY pr.updated_at DESC NULLS LAST, pr.created_at DESC NULLS LAST, pr.price_id DESC
      LIMIT 1
    ) pl ON true
    GROUP BY c.creator_id
  ),
  playlists AS (
    SELECT
      c.creator_id,
      COUNT(DISTINCT p.playlist_id) AS playlists_count,
      COALESCE(
        JSONB_AGG(DISTINCT
          JSONB_BUILD_OBJECT(
            'playlist_id',   p.playlist_id,
            'title',         p.playlist_title,
            'bundle_price',  p.bundle_price,
            'contents', COALESCE((
              SELECT JSONB_AGG(
                      JSONB_BUILD_OBJECT(
                        'content_id',     ct2.content_id,
                        'title',          ct2.title,
                        'description',    ct2.description,
                        'thumbnail',      ct2.thumbnail,
                        'teaser',         ct2.teaser,
                        'video',          ct2.video,
                        'age_restriction',ct2.age_restriction,
                        'is_paid',        ct2.is_paid,
                        'genre',          ct2.genre,
                        'views_count',    ct2.views_count,
                        'likes_count',    ct2.likes_count,
                        'share_count',    ct2.share_count,
                        'comment_count',  ct2.comment_count,
                        'status',         ct2.status,
                        'created_at',     ct2.created_at,
                        'updated_at',     ct2.updated_at,
                        -- prices
                        'price',                 COALESCE(pl2.price, 0),           -- per-video latest price
                        'playlist_item_price',   COALESCE(pd2.price, 0)            -- price set on playlist_details
                      )
                      ORDER BY ct2.content_id
                    )
              FROM playlist_details pd2
              JOIN content ct2
                ON ct2.content_id = pd2.content_id
              AND ct2.is_deleted = 0
              -- latest price for the content in this creator's catalog
              LEFT JOIN LATERAL (
                SELECT pr2.price
                FROM price_lists pr2
                WHERE pr2.content_id = ct2.content_id
                  AND pr2.creator_id = c.creator_id
                ORDER BY pr2.updated_at DESC NULLS LAST, pr2.created_at DESC NULLS LAST, pr2.price_id DESC
                LIMIT 1
              ) pl2 ON true
              WHERE pd2.playlist_id = p.playlist_id
                AND pd2.is_deleted = 0
            ), '[]'::jsonb)
          )
        ) FILTER (WHERE p.playlist_id IS NOT NULL),
        '[]'::jsonb
      ) AS playlists
    FROM creator c
    LEFT JOIN playlist p
      ON p.creator_id = c.creator_id
    AND p.is_deleted = 0
    GROUP BY c.creator_id
  )
  SELECT
    c.creator_id,
    c.username,
    (c.first_name || ' ' || c.last_name) AS full_name,
    c.profile_image,
    COALESCE(v.videos_count, 0)         AS number_of_videos,
    COALESCE(v.videos, '[]'::jsonb)     AS all_videos,
    COALESCE(p.playlists_count, 0)      AS number_of_playlists,
    COALESCE(p.playlists, '[]'::jsonb)  AS playlists_with_content
  FROM creator c
  LEFT JOIN videos    v ON v.creator_id = c.creator_id
  LEFT JOIN playlists p ON p.creator_id = c.creator_id
  WHERE c.creator_id = :creator_id
    AND c.is_deleted = 0;
      `;
    try {
      const results = await sequelize.query(query, {
        replacements: {
          creator_id,
        },
        type: sequelize.QueryTypes.SELECT,
      });

      return {
        ok: true,
        data: results,
      };
    } catch (error) {
      console.error("Error getting creator detail:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to fetch creator detail",
        error: error.message,
      };
    }
  }

  // const { Op } = require("sequelize");

  async deletePlaylistContent(playlistId, contentIds, uuid) {
    const t = await sequelize.transaction();
    try {
      console.log(uuid);
      // Verify playlist ownership
      const playlist = await Playlist.findOne({
        where: {
          playlist_id: playlistId,
          uuid: uuid,
          is_deleted: 0,
        },
        transaction: t,
      });

      if (!playlist) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Playlist not found or not owned by creator",
        };
      }

      // Delete multiple content entries from playlist
      const deletedCount = await PlaylistDetails.destroy({
        where: {
          playlist_id: playlistId,
          content_id: {
            [Op.in]: contentIds, // <-- handles multiple IDs
          },
        },
        transaction: t,
      });

      if (deletedCount === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "None of the provided contents were found in this playlist",
        };
      }

      // Update content table
      await Content.update(
        { playlist_id: null, is_playlist: false },
        {
          where: {
            content_id: {
              [Op.in]: contentIds,
            },
          },
          transaction: t,
        }
      );

      await t.commit();
      return {
        ok: true,
        message: "Contents removed from playlist successfully",
      };
    } catch (error) {
      await t.rollback();
      console.error("Error removing contents:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to remove contents from playlist",
        error: error.message,
      };
    }
  }

  async getEarnings(creator_id) {
    const query = `WITH content_earnings AS (
  SELECT
    c.creator_id,
    c.content_id,
    c.title,
    COUNT(o.order_id) AS orders_count,
    COALESCE(COUNT(o.order_id) * MAX(p.price), 0) AS content_earning
  FROM content c
  LEFT JOIN orders o 
    ON o.content_id = c.content_id
    AND o.status = 'successful'
    AND DATE_TRUNC('month', o.created_at) = DATE_TRUNC('month', CURRENT_DATE)
  LEFT JOIN price_lists p 
    ON p.content_id = c.content_id
  WHERE c.creator_id = :creator_id
  GROUP BY c.creator_id, c.content_id, c.title
)
SELECT
  cr.creator_id,
  cr.username,
  COALESCE(SUM(ce.content_earning), 0) AS total_earning,
  COALESCE(
    JSON_AGG(
      JSON_BUILD_OBJECT(
        'content_id', ce.content_id,
        'title',      ce.title,
        'orders',     ce.orders_count,
        'earning',    ce.content_earning
      )
      ORDER BY ce.content_earning DESC
    ) FILTER (WHERE ce.content_id IS NOT NULL),
    '[]'::json
  ) AS videos
FROM creator cr
LEFT JOIN content_earnings ce
  ON ce.creator_id = cr.creator_id
WHERE cr.creator_id = :creator_id
GROUP BY cr.creator_id, cr.username;
`;
    try {
      const results = await sequelize.query(query, {
        replacements: { creator_id },
        type: sequelize.QueryTypes.SELECT,
      });

      if (!results || results.length === 0) {
        return {
          ok: false,
          code: 404,
          message: "Creator not found",
        };
      }
      return {
        ok: true,
        data: results,
      };
    } catch (error) {
      console.error("Error getting earnings:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to get earnings",
        error: error.message,
      };
    }
  }
}

module.exports = new creatorRepository();
