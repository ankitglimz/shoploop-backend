// utils/s3Upload.js
const {
  PutObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  HeadObjectCommand,
} = require("@aws-sdk/client-s3");
const s3 = require("../config/s3Client");
const crypto = require("crypto");

// Set ACL to public-read so the URL is viewable without CloudFront or signed URLs
async function uploadBufferToS3({ bucket, key, body, contentType }) {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ...(contentType ? { ContentType: contentType } : {}),
    ACL: "public-read",
  });
  await s3.send(command);
  return { bucket, key };
}

// Generate file hash for duplicate detection
function generateFileHash(buffer) {
  return crypto.createHash("md5").update(buffer).digest("hex");
}

// Check if file already exists in S3 using hash
async function checkFileExists(bucket, hash) {
  try {
    const command = new HeadObjectCommand({
      Bucket: bucket,
      Key: `hashed/${hash}`,
    });
    await s3.send(command);
    return true;
  } catch (error) {
    return false;
  }
}

// Multipart upload for large files
async function multipartUpload({
  bucket,
  key,
  body,
  contentType,
  chunkSize = 5 * 1024 * 1024,
}) {
  const fileSize = body.length;

  // Use regular upload for small files
  if (fileSize < chunkSize) {
    return await uploadBufferToS3({ bucket, key, body, contentType });
  }

  try {
    // Initialize multipart upload
    const createCommand = new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ACL: "public-read",
    });

    const { UploadId } = await s3.send(createCommand);
    const parts = [];

    // Upload parts
    for (let i = 0; i < Math.ceil(fileSize / chunkSize); i++) {
      const start = i * chunkSize;
      const end = Math.min(start + chunkSize, fileSize);
      const partBody = body.slice(start, end);

      const uploadPartCommand = new UploadPartCommand({
        Bucket: bucket,
        Key: key,
        PartNumber: i + 1,
        UploadId,
        Body: partBody,
      });

      const { ETag } = await s3.send(uploadPartCommand);
      parts.push({
        ETag,
        PartNumber: i + 1,
      });
    }

    // Complete multipart upload
    const completeCommand = new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId,
      MultipartUpload: { Parts: parts },
    });

    await s3.send(completeCommand);
    return { bucket, key };
  } catch (error) {
    // Abort multipart upload on error
    try {
      const abortCommand = new AbortMultipartUploadCommand({
        Bucket: bucket,
        Key: key,
        UploadId,
      });
      await s3.send(abortCommand);
    } catch (abortError) {
      console.error("Error aborting multipart upload:", abortError);
    }
    throw error;
  }
}

// Smart upload with hashing and deduplication
async function smartUpload({ bucket, key, body, contentType }) {
  const fileHash = generateFileHash(body);
  const hashedKey = `hashed/${fileHash}`;

  // Check if file already exists
  const exists = await checkFileExists(bucket, fileHash);
  if (exists) {
    return {
      bucket,
      key: hashedKey,
      deduplicated: true,
      hash: fileHash,
    };
  }

  // Upload new file using multipart for large files
  const result = await multipartUpload({
    bucket,
    key: hashedKey,
    body,
    contentType,
  });

  return {
    ...result,
    deduplicated: false,
    hash: fileHash,
  };
}

/**
 * Returns a presigned URL for uploading a single multipart part.
 * @param {object} params
 * @param {string} params.bucket     - S3 bucket name
 * @param {string} params.key        - Object key
 * @param {string} params.uploadId   - Multipart upload ID
 * @param {number} params.partNumber - Part number (1..10,000)
 * @param {number} [params.expiresIn=600] - URL TTL in seconds (max 7 days)
 * @returns {Promise<string>} Presigned URL
 */
async function getPresignedPartUrl({
  bucket,
  key,
  uploadId,
  partNumber,
  expiresIn = 600,
}) {
  if (!bucket || !key || !uploadId || !partNumber) {
    throw new Error("bucket, key, uploadId, partNumber are required");
  }

  const s3 = new S3Client({
    region: process.env.AWS_REGION || "ap-south-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
    // Uncomment if Transfer Acceleration is enabled on the bucket:
    // useAccelerateEndpoint: true,
  });

  const cmd = new UploadPartCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: Number(partNumber),
  });

  return getSignedUrl(s3, cmd, { expiresIn });
}

/**
 * Complete a multipart upload.
 * @param {object} params
 * @param {string} params.bucket
 * @param {string} params.key
 * @param {string} params.uploadId
 * @param {{ETag:string, PartNumber:number}[]} params.parts  // must be 1..10,000 and sorted
 * @returns {Promise<{bucket:string,key:string,location:string}>}
 */
async function completeMultipartUpload({ bucket, key, uploadId, parts }) {
  if (
    !bucket ||
    !key ||
    !uploadId ||
    !Array.isArray(parts) ||
    parts.length === 0
  ) {
    throw new Error("bucket, key, uploadId, parts[] required");
  }

  // Normalize: remove quotes around ETags (browsers often return them quoted)
  const normalized = parts
    .map((p) => ({
      ETag: String(p.ETag || "").replaceAll('"', ""),
      PartNumber: Number(p.PartNumber),
    }))
    // dedupe in case of retries
    .reduce((acc, p) => {
      acc.set(p.PartNumber, p);
      return acc;
    }, new Map());

  const sorted = Array.from(normalized.values()).sort(
    (a, b) => a.PartNumber - b.PartNumber
  );

  const s3 = new S3Client({
    region: process.env.AWS_REGION || "ap-south-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
    // useAccelerateEndpoint: true,
  });

  const cmd = new CompleteMultipartUploadCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    MultipartUpload: { Parts: sorted },
  });

  const out = await s3.send(cmd);
  return { bucket: out.Bucket, key: out.Key, location: out.Location };
}

/**
 * Abort a multipart upload.
 * @param {object} params
 * @param {string} params.bucket
 * @param {string} params.key
 * @param {string} params.uploadId
 * @returns {Promise<{ok: true}>}
 */
async function abortMultipartUpload({ bucket, key, uploadId }) {
  if (!bucket || !key || !uploadId) {
    throw new Error("bucket, key, uploadId required");
  }

  const s3 = new S3Client({
    region: process.env.AWS_REGION || "ap-south-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
    // useAccelerateEndpoint: true, // if Transfer Acceleration enabled on bucket
  });

  await s3.send(
    new AbortMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
    })
  );

  return { ok: true };
}

function publicS3Url(key) {
  return `https://glimz.s3.ap-south-1.amazonaws.com/${key}`;
}

module.exports = {
  uploadBufferToS3,
  multipartUpload,
  smartUpload,
  generateFileHash,
  checkFileExists,
  publicS3Url,
};
