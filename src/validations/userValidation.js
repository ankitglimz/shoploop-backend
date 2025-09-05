const Joi = require("joi");

// Validation user mobile number
exports.userSchema = Joi.object({
  mobile_no: Joi.string()
    .pattern(/^\d{10}$/) // Regular expression to ensure exactly 10 digits
    .required()
    .messages({
      "string.pattern.base": "Mobile number should be a 10-digit number",
      "string.empty": "Mobile number cannot be empty",
      "any.required": "Mobile number is required",
    }),
  // isCreator: Joi.number().integer().valid(0, 1).required().messages({
  //   "number.base": "isCreator must be a number (0 or 1)",
  //   "number.integer": "isCreator must be an integer (0 or 1)",
  //   "any.only": "isCreator must be 0 or 1",
  //   "any.required": "isCreator is required",
  // }),
});

// Validation mobile number OTP
exports.otpSchema = Joi.object({
  mobile_no: Joi.string()
    .pattern(/^\d{10}$/) // Regular expression to ensure exactly 10 digits
    .required()
    .messages({
      "string.pattern.base": "Mobile number should be a 10-digit number",
      "string.empty": "Mobile number cannot be empty",
      "any.required": "Mobile number is required",
    }),
  otp: Joi.string()
    .pattern(/^\d{4}$/) // Ensures exactly 4 digits
    .required()
    .messages({
      "string.pattern.base": "OTP should be a 4-digit number", // Custom message for pattern violation
      "string.empty": "OTP cannot be empty", // Custom message for empty string
      "any.required": "OTP is required", // Custom message for missing OTP
    }),
});

exports.userDetailSchema = Joi.string().min(3).max(100).required().messages({
  "string.base": "Name should be a string.",
  "string.empty": "Name cannot be empty.",
  "string.min": "Name should have a minimum length of 3 characters.",
  "string.max": "Name should have a maximum length of 100 characters.",
  "any.required": "Name is required.",
});
