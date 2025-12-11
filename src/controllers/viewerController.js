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
    console.log(req.file);
    const { first_name, last_name, username, email } = req.body;
    const existingUser = await viewerRepository.getViewerDetail(uuid);
    if (existingUser) {
      return res.json({
        status: false,
        code: 409,
        message: "User already registered!!",
      });
    }
    if (email) {
      const existingEmail = await viewerRepository.getEmail(email);
      if (existingEmail) {
        return res.status(409).json({
          status: false,
          code: 409,
          message: "Email already in use!!",
        });
      }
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

    const viewer = await viewerRepository.createViewer(
      uuid,
      first_name || null,
      last_name || null,
      email || null,
      username,
      req.file
    );

    console.log(viewer);
    if (viewer) {
      await userRepository.updateUser(uuid, isCreator, username, email);
      return res.json({
        status: true,
        code: 200,
        message: "Viewer registered",
        viewer,
      });
    } else {
      return res.json({
        status: false,
        code: 500,
        message: "Failed to register viewer",
      });
    }
  } catch (error) {
    logger.logError(error);
    console.log(error);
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

exports.updateViewer = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const updateData = req.body;

    // Optional: Add validation for updateData here using Joi

    const result = await viewerRepository.updateViewer(uuid, updateData);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        message: result.message || "Failed to update viewer",
        error: result.error,
      });
    }

    return res.json({
      status: true,
      message: "Viewer profile updated successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error updating viewer:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// exports.deleteViewer = async (req, res) => {
//   try {
//     const uuid = req.headers["uuid"];

//     const result = await viewerRepository.deleteViewer(uuid);

//     if (!result.ok) {
//       return res.status(result.code || 500).json({
//         status: false,
//         message: result.message || "Failed to delete viewer account",
//         error: result.error,
//       });
//     }

//     return res.json({
//       status: true,
//       message: result.message,
//     });
//   } catch (error) {
//     logger.logError("Error deleting viewer:", error);
//     return res.status(500).json({
//       status: false,
//       code: 500,
//       message: "Internal server error",
//       error: error.message,
//     });
//   }
// };
