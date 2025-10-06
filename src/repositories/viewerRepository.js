require("dotenv").config();
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const sequelize = require("../models/index");
const Viewers = require("../models/viewers/viewer");
const userRepository = require("../repositories/userRepository");
const path = require("path");
const { uploadBufferToS3, publicS3Url } = require("../utils/s3UploadOld");
const { Sequelize, QueryTypes, Op } = require("sequelize");
const Whishlist = require("../models/wishlists/wishlist");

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
      return createViewer;
    } catch (error) {
      console.log(error);
    }
  }

  async getUsername(username) {
    try {
      const result = await Viewers.findOne({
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
      const result = await Viewers.findOne({
        where: {
          email: email,
          is_deleted: 0,
        },
      });
      return result;
    } catch (error) {
      console.log(error);
    }
  }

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
