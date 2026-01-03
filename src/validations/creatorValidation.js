const Joi = require("joi");

exports.creatorSchema = Joi.object({
  first_name: Joi.string()
    .trim()
    .pattern(/^[A-Za-z]+$/) // only letters
    .min(2)
    .max(50)
    .optional()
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
    .optional()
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
    .optional()
    .messages({
      "string.email": "Provide a valid email address",
      "string.empty": "Email cannot be empty",
      "any.required": "Email is required",
    }),
  channel_name: Joi.string()
    .trim()
    .max(255)
    .empty("") // interpret "" as undefined
    .optional()
    .messages({
      "string.max": "channel_name must be at most 255 characters",
    }),

  // Optional URL; http/https; empty string allowed
  channel_link: Joi.string()
    .trim()
    .uri({ scheme: ["http", "https"] })
    .empty("")
    .optional()
    .messages({
      "string.uri": "channel_link must be a valid URL (http or https)",
    }),

  // Optional subscribers; allow number or numeric string; empty string allowed
  subscribers: Joi.string()
    .trim()
    .pattern(/^\d+$/) // only digits
    .strict() // must be a string type (no number -> string coercion)
    .empty("") // allow empty string as "no value"
    .optional()
    .messages({
      "string.base": "subscribers must be a string of digits",
      "string.pattern.base": "subscribers must contain only digits",
    }),

  content_length: Joi.string()
    .trim()
    .insensitive() // allow case-insensitive matching
    .valid("less than 10 min", "10-20 min", "20-30 min", "greater than 30 min")
    .empty("")
    .optional()
    .messages({
      "any.only":
        'content_length must be one of: "less than 10 min", "10-20 min", "20-30 min", "greater than 30 min"',
    }),
});

// Content upload validation schema
// exports.contentUploadSchema = Joi.object({
//   title: Joi.string().required(),
//   description: Joi.string().required(),
//   // category: Joi.string().required(),
//   // duration: Joi.number().required(),
//   // is_public: Joi.boolean().default(true),
//   adult: Joi.boolean().default(false),
//   is_playlist: Joi.boolean().default(false),
//   is_paid: Joi.boolean().default(false),
//   // tags: Joi.string().optional(),
//   playlist_id: Joi.string().allow("").optional(),
// });
