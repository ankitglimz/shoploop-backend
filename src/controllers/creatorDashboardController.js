const Joi = require("joi");
const jwt = require("jsonwebtoken");
const userRepository = require("../repositories/userRepository");
const creatorDashboardRepository = require("../repositories/creatorDashboardRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");

exports.getDashboardData = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const creator = await userRepository.getUserDetail(uuid);
    if (creator.is_creator === 0 || !creator) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Creator not found.",
      });
    }
    const dashboardData =
      await creatorDashboardRepository.getCreatorDashboardData(uuid);
    return res.json({
      status: true,
      code: 200,
      message: "Creator dashboard data fetched successfully.",
      data: dashboardData,
    });
  } catch (error) {
    console.error("Error fetching creator dashboard data:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to fetch creator dashboard data.",
      error: error.message,
    });
  }
};
