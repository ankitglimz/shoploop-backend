const Joi = require("joi");
const jwt = require("jsonwebtoken");
const creatorValidation = require("../validations/creatorValidation.js");
const creatorRepository = require("../repositories/creatorRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const userRepository = require("../repositories/userRepository");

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
