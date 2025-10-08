const Joi = require("joi");
const jwt = require("jsonwebtoken");
const creatorValidation = require("../validations/creatorValidation.js");
const creatorRepository = require("../repositories/creatorRepository");
const moment = require("moment-timezone");
const axios = require("axios");
const logger = require("../utils/logger");
const userRepository = require("../repositories/userRepository");
const s3 = require("../config/s3Client.js");
const { HeadObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");

exports.meta = async (req, res) => {
  try {
    const bucket = process.env.AWS_S3_BUCKET;
    const key = decodeURIComponent(req.query.key);

    const head = await s3.send(
      new HeadObjectCommand({ Bucket: bucket, Key: key })
    );
    res.json({
      bucket,
      key,
      size: Number(head.ContentLength || 0),
      contentType: head.ContentType || null,
      etag: head.ETag || null,
      lastModified: head.LastModified || null,
      cacheControl: head.CacheControl || null,
      contentDisposition: head.ContentDisposition || null,
      contentEncoding: head.ContentEncoding || null,
      versionId: head.VersionId || null,
      metadata: head.Metadata || {}, // your x-amz-meta-*
    });
  } catch (e) {
    console.error(e);
    res.status(e.$metadata?.httpStatusCode || 500).json({
      error: "Failed to fetch metadata",
      detail: e.name || "UnknownError",
    });
  }
};
