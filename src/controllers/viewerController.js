const Joi = require("joi");
const jwt = require("jsonwebtoken");
const viewerValidation = require("../validations/viewerValidation.js");
const viewerRepository = require("../repositories/viewerRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const userRepository = require("../repositories/userRepository");

exports.createViewer = async (req, res) => {
  const data = req.body;
  const { error } = viewerValidation.viewerSchema.validate(data);
  if (error)
    return res.json({
      status: false,
      code: 202,
      message: error.details[0].message,
    });

  try {
    const uuid = req.headers["uuid"];
    const { first_name, last_name, username, email } = req.body;
    const existingUser = await viewerRepository.getViewerDetail(uuid);
    if (existingUser) {
      return res.json({
        status: false,
        code: 409,
        message: "User already registered!!",
      });
    }
    const existingEmail = await viewerRepository.getEmail(email);
    if (existingEmail) {
      return res.status(409).json({
        status: false,
        code: 409,
        message: "Email already in use!!",
      });
    }
    const existingUsername = await viewerRepository.getUsername(username);
    if (existingUsername) {
      return res.status(409).json({
        status: false,
        code: 409,
        message: "Username not available",
      });
    }
    const isCreator = 0;
    await userRepository.updateUser(uuid, isCreator);
    const viewer = await viewerRepository.createViewer(
      uuid,
      first_name,
      last_name,
      email,
      username,
      req.file
    );
    return res.json({
      status: true,
      code: 200,
      message: "Viewer registered",
      viewer,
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

exports.getViewerDetail = async (req, res) => {
  const uuid = req.headers["uuid"];
  const ViewerDetail = await viewerRepository.getViewerDetail(uuid);
  if (!ViewerDetail) {
    return res.json({
      status: true,
      code: 200,
      message: "Viewer is not Registered",
    });
  }
  return res.json({
    status: true,
    code: 200,
    message: "Viewer is Registered",
    ViewerDetail,
  });
};
