const Joi = require("joi");

exports.viewerSchema = Joi.object({
  first_name: Joi.string()
    .trim()
    .pattern(/^[A-Za-z]+$/) // only letters
    .min(2)
    .max(50)
    .required()
    .messages({
      "string.empty": "First Name cannot be empty",
      "string.min": "First Name must be at least 2 letters",
      "string.max": "First Name must be at most 50 letters",
      "string.pattern.base": "First Name must contain only letters (A-Z, a-z)",
      "any.required": "First Name is required",
    }),
  last_name: Joi.string()
    .trim()
    .pattern(/^[A-Za-z]+$/) // only letters
    .min(2)
    .max(50)
    .required()
    .messages({
      "string.empty": "First Name cannot be empty",
      "string.min": "First Name must be at least 2 letters",
      "string.max": "First Name must be at most 50 letters",
      "string.pattern.base": "First Name must contain only letters (A-Z, a-z)",
      "any.required": "First Name is required",
    }),
  username: Joi.string()
    .trim()
    .lowercase()
    .pattern(/^[a-z][a-z0-9._]{2,29}$/)
    .required()
    .messages({
      "string.empty": "Username cannot be empty",
      "any.required": "Username is required",
      "string.pattern.base":
        "Username must start with a letter and can contain letters, numbers, underscores, and dots (3–30 chars)",
    }),

  email: Joi.string()
    .trim()
    .lowercase()
    .email({ tlds: { allow: false } })
    .required()
    .messages({
      "string.email": "Provide a valid email address",
      "string.empty": "Email cannot be empty",
      "any.required": "Email is required",
    }),

  profile_image: Joi.any().optional(),
});
