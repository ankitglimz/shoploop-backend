const Joi = require("joi");
const logger = require("../utils/logger");
const sellerLeadRepository = require("../repositories/sellerLeadRepository");

const leadSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(120).required(),
  brand_name: Joi.string().trim().min(2).max(200).required(),
  instagram_handle: Joi.string().trim().max(200).optional().allow("", null),
  email: Joi.string().trim().lowercase().email({ tlds: { allow: false } }).optional().allow("", null),
  phone_no: Joi.string().trim().max(30).optional().allow("", null),
  city_state: Joi.string().trim().max(200).optional().allow("", null),
  website: Joi.string().trim().max(500).optional().allow("", null),
  sell_as: Joi.string().trim().max(100).optional().allow("", null),
  sell_as_other: Joi.string().trim().max(200).optional().allow("", null),
  top_skus: Joi.array().items(Joi.string().trim().max(200)).max(3).optional(),
});

exports.submitLead = async (req, res) => {
  try {
    const { error, value } = leadSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: error.details[0].message,
      });
    }

    const payload = {
      full_name: value.full_name,
      brand_name: value.brand_name,
      instagram_handle: value.instagram_handle || null,
      email: value.email || null,
      phone_no: value.phone_no || null,
      city_state: value.city_state || null,
      website: value.website || null,
      sell_as: value.sell_as || null,
      sell_as_other: value.sell_as_other || null,
      top_skus: value.top_skus || [],
    };

    const result = await sellerLeadRepository.createLead(payload);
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
      message: "Lead submitted successfully",
      data: result.data,
    });
  } catch (error) {
    logger.logError("Error submitting seller lead:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
    });
  }
};

exports.listLeads = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const result = await sellerLeadRepository.listLeads(page, limit);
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
      message: "Leads fetched successfully",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    logger.logError("Error listing seller leads:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Internal server error",
    });
  }
};
