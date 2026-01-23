require("dotenv").config();
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const sequelize = require("../models/index");
const Viewers = require("../models/viewers/viewer");
const userRepository = require("../repositories/userRepository");
const path = require("path");
const { Sequelize, QueryTypes, Op } = require("sequelize");
const Whishlist = require("../models/wishlists/wishlist");
const { upload } = require("../utils/uploader");
const fs = require("fs");
// const path = require("path");
const { uploadLocalFileMultipart } = require("../utils/s3Upload");
const fsPromises = require("fs/promises");
const { publicS3UrlProfile } = require("../utils/uploader");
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

class viewerRepository {
  async createViewer(
    uuid,
    first_name,
    last_name,
    email,
    username,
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
      console.log("Profile file received in repo:", profileFile);
      if (profileFile && profileFile.size > 0) {
        const ext = pickExtension(
          profileFile.mimetype,
          profileFile.originalname
        );
        const key = `profile/${uuid}${ext}`;
        console.log("Uploading profile image to S3 with key:", key);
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
        // await upload({
        //   bucket: PROFILE_BUCKET,
        //   key,
        //   body: profileFile.buffer,
        //   contentType: profileFile.mimetype || undefined,
        //   contentId: null,
        //   uuid: uuid,
        // });

        profile_image_url = publicS3UrlProfile(key);
      }

      const createViewer = await Viewers.create({
        user_id: result.user_id,
        uuid: uuid,
        first_name: first_name,
        last_name: last_name,
        email: email,
        username: username,
        mobile_no: result.mobile_no,
        profile_image: profile_image_url,
      });

      console.log("Viewer created:", createViewer);
      // const updateUser = await Users.update(
      //   {
      //     username: username,
      //     email: email,
      //   },
      //   {
      //     where: {
      //       uuid: uuid,
      //     },
      //   }
      // );
      return createViewer;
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

  async getViewerDetail(uuid) {
    try {
      const result = await Viewers.findOne({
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
    }
  }

  async updateViewer(uuid, updateData) {
    const t = await sequelize.transaction();
    try {
      const [affectedCount] = await Viewers.update(updateData, {
        where: {
          uuid: uuid,
          is_deleted: 0,
        },
        transaction: t,
      });

      const [Count] = await Users.update(updateData, {
        where: {
          uuid: uuid,
          is_deleted: 0,
        },
        transaction: t,
      });

      if (affectedCount === 0 || Count === 0) {
        await t.rollback();
        return {
          ok: false,
          code: 404,
          message: "Viewer not found or no changes were made.",
        };
      }

      const updatedViewer = await this.getViewerDetail(uuid);
      await t.commit();

      return {
        ok: true,
        data: updatedViewer,
      };
    } catch (error) {
      await t.rollback();
      console.error("Error updating viewer:", error);
      return {
        ok: false,
        code: 500,
        message: "Failed to update viewer",
        error: error.message,
      };
    }
  }

  // async deleteViewer(uuid) {
  //   const t = await sequelize.transaction();
  //   try {
  //     const viewer = await this.getViewerDetail(uuid);
  //     if (!viewer) {
  //       await t.rollback();
  //       return {
  //         ok: false,
  //         code: 404,
  //         message: "Viewer not found.",
  //       };
  //     }

  //     // Soft delete the viewer
  //     const [affectedCount] = await Viewers.destroy(
  //       // { is_deleted: 1 },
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
  //         message: "Viewer not found or already deleted.",
  //       };
  //     }

  //     // Soft delete the user
  //     await userRepository.userSoftDelete(viewer.mobile_no, uuid);

  //     await t.commit();
  //     return { ok: true, message: "Viewer account deleted successfully." };
  //   } catch (error) {
  //     await t.rollback();
  //     console.error("Error deleting viewer:", error);
  //     return {
  //       ok: false,
  //       code: 500,
  //       message: "Failed to delete viewer account.",
  //       error: error.message,
  //     };
  //   }
  // }

  // async getWhishlist(whishlist_id, uuid) {
  //   try {
  //     const query = `SELECT
  //       w.whishlist_id,
  //       w.whishlist_name,
  //       w.uuid,
  //       w.user_id,
  //       v.username,
  //       wd.content_id,
  //       c.title,
  //       c.video,
  //       c.thumbnail,
  //       c.teaser,
  //       c.likes_count,
  //       c.comment_count,
  //       c.share_count,
  //       c.views_count
  //     FROM whishlist w
  //     INNER JOIN viewer v ON v.user_id = w.user_id
  //     LEFT JOIN whishlist_details wd ON wd.whishlist_id = w.whishlist_id AND wd.is_deleted = 0
  //     LEFT JOIN content c ON c.content_id = wd.content_id
  //     WHERE w.user_id = :userId AND w.is_deleted = 0
  //     ORDER BY w.whishlist_id DESC, w.created_at DESC`;

  //     return whishlistDetail;
  //   } catch (error) {
  //     console.log(error);
  //   }
  // }

  // async createWhishlist(data) {
  //   try{
  //     if(data.whishlist_id){

  //     }
  //   }
  // }
}

module.exports = new viewerRepository();
