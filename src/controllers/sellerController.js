const Joi = require("joi");
const logger = require("../utils/logger");
const sellerRepository = require("../repositories/sellerRepository");

const sellerCreateSchema = Joi.object({
  username: Joi.string()
    .trim()
    .lowercase()
    .pattern(/^[a-z][a-z0-9._]{2,29}$/)
    .required(),
  first_name: Joi.string().trim().max(50).optional().allow(null, ""),
  last_name: Joi.string().trim().max(50).optional().allow(null, ""),
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).optional().allow(null, ""),
  business_name: Joi.string().trim().max(255).optional().allow(null, ""),
  website_url: Joi.string().trim().uri({ scheme: ["http", "https"] }).optional().allow(null, ""),
  bio: Joi.string().trim().max(2000).optional().allow(null, ""),
  profile_image: Joi.string().trim().optional().allow(null, ""),
});

exports.createSeller = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const { error, value } = sellerCreateSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ status: false, code: 400, message: error.details[0].message });
    }

    const existing = await sellerRepository.getSellerDetail(uuid);
    if (existing) {
      return res.status(409).json({ status: false, code: 409, message: "Seller already registered" });
    }

    const existingUsername = await sellerRepository.getUsername(value.username);
    if (existingUsername) {
      return res.status(409).json({ status: false, code: 409, message: "Username not available" });
    }

    if (value.email) {
      const existingEmail = await sellerRepository.getEmail(value.email);
      if (existingEmail) {
        return res.status(409).json({ status: false, code: 409, message: "Email already in use" });
      }
    }

    const result = await sellerRepository.createSeller(uuid, value);
    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message,
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Seller registered",
      seller: result.data,
    });
  } catch (error) {
    logger.logError("Error creating seller:", error);
    return res.status(500).json({ status: false, code: 500, message: "Server error" });
  }
};

exports.getSellerDetail = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const sellerDetail = await sellerRepository.getSellerDetail(uuid);
    if (!sellerDetail) {
      return res.status(200).json({ status: true, code: 200, message: "Seller is not Registered" });
    }
    return res.status(200).json({ status: true, code: 200, message: "Seller is Registered", sellerDetail });
  } catch (error) {
    logger.logError("Error fetching seller detail:", error);
    return res.status(500).json({ status: false, code: 500, message: "Internal server error" });
  }
};

exports.getSellerDetailById = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const sellerDetail = await sellerRepository.getSellerDetailById(sellerId);
    if (!sellerDetail) {
      return res.status(404).json({ status: false, code: 404, message: "Seller not found" });
    }
    return res.status(200).json({ status: true, code: 200, message: "Seller found", sellerDetail });
  } catch (error) {
    logger.logError("Error fetching seller by id:", error);
    return res.status(500).json({ status: false, code: 500, message: "Internal server error" });
  }
};

exports.updateSeller = async (req, res) => {
  try {
    const uuid = req.headers["uuid"];
    const result = await sellerRepository.updateSeller(uuid, req.body);

    if (!result.ok) {
      return res.status(result.code || 500).json({
        status: false,
        code: result.code || 500,
        message: result.message,
        error: result.error,
      });
    }

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Seller profile updated successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error updating seller:", error);
    return res.status(500).json({ status: false, code: 500, message: "Internal server error" });
  }
};

exports.openSellerWebsite = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const seller = await sellerRepository.getSellerDetailById(sellerId);
    if (!seller) return res.status(404).send("Seller not found");

    const url = seller.website_url;
    if (!url) return res.status(404).send("Seller website not set");

    return res.redirect(302, url);
  } catch (error) {
    logger.logError("Error in openSellerWebsite:", error);
    return res.status(500).send("Failed to open seller website");
  }
};
