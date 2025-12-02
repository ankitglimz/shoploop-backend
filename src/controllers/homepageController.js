const Joi = require("joi");
const jwt = require("jsonwebtoken");
const userRepository = require("../repositories/userRepository");
const homepageRepository = require("../repositories/homepageRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");

exports.getHomepageData = async (req, res) => {
  try {
    const { content_id } = req.params;

    const data = await homepageRepository.getHomepageData(content_id);
    return res.json({
      status: true,
      code: 200,
      message: "Homepage data fetched successfully.",
      data: data,
    });
  } catch (error) {
    console.error("Error fetching homepage data:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to fetch homepage data.",
      error: error.message,
    });
  }
};
