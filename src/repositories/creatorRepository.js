require("dotenv").config();
const Users = require("../models/user/users");
const UserOTP = require("../models/user/userOTP");
const UserAuth = require("../models/user/userAuth");
const sequelize = require("../models/index");
const Creators = require("../models/creator/creators");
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
    }
  }
}

module.exports = new creatorRepository();
