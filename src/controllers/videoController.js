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
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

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

/**
 * Stream video with HTTP Range support for chunked delivery
 * Eliminates buffering issues by supporting partial content requests
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
exports.streamVideo = async (req, res) => {
  try {
    const bucket = process.env.AWS_S3_BUCKET;
    const key = decodeURIComponent(req.query.key || req.params.key);

    if (!key) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Video key is required",
      });
    }

    // Get video metadata first
    const headCommand = new HeadObjectCommand({ Bucket: bucket, Key: key });
    const headResult = await s3.send(headCommand);
    const fileSize = headResult.ContentLength;
    const contentType = headResult.ContentType || "video/mp4";

    // Parse range header
    const range = req.headers.range;

    if (!range) {
      // If no range header, send the whole file
      res.writeHead(200, {
        "Content-Length": fileSize,
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000",
      });

      const getCommand = new GetObjectCommand({ Bucket: bucket, Key: key });
      const data = await s3.send(getCommand);
      data.Body.pipe(res);
      return;
    }

    // Parse range header (format: "bytes=start-end")
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;

    // Validate range
    if (start >= fileSize || end >= fileSize) {
      res.status(416).json({
        status: false,
        code: 416,
        message: "Requested range not satisfiable",
      });
      return;
    }

    // Set partial content headers (HTTP 206)
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": chunkSize,
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=31536000",
    });

    // Stream the requested chunk from S3
    const getCommand = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      Range: `bytes=${start}-${end}`,
    });

    const data = await s3.send(getCommand);
    data.Body.pipe(res);
  } catch (error) {
    console.error("Error streaming video:", error);
    if (!res.headersSent) {
      res.status(500).json({
        status: false,
        code: 500,
        message: "Failed to stream video",
        error: process.env.NODE_ENV === "development" ? error.message : undefined,
      });
    }
  }
};

/**
 * Get presigned streaming URL for a video
 * Returns a URL that supports range requests
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
exports.getStreamingUrl = async (req, res) => {
  try {
    const { contentId } = req.params;

    if (!contentId) {
      return res.status(400).json({
        status: false,
        code: 400,
        message: "Content ID is required",
      });
    }

    // Get content details
    const content = await creatorRepository.getContentById(contentId);

    if (!content || !content.ok) {
      return res.status(404).json({
        status: false,
        code: 404,
        message: "Content not found",
      });
    }

    // Extract S3 key from video URL
    const videoUrl = content.data.video;
    const key = videoUrl.replace(
      `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/`,
      ""
    );

    // Generate presigned URL with 1 hour expiration
    const command = new GetObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET,
      Key: key,
    });

    const streamingUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });

    return res.status(200).json({
      status: true,
      code: 200,
      message: "Streaming URL generated",
      data: {
        streamingUrl,
        expiresIn: 3600,
        contentId: content.data.content_id,
        title: content.data.title,
        thumbnail: content.data.thumbnail,
      },
    });
  } catch (error) {
    console.error("Error generating streaming URL:", error);
    return res.status(500).json({
      status: false,
      code: 500,
      message: "Failed to generate streaming URL",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
};
