// src/utils/uploader.js
const fs = require("fs");
const {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} = require("@aws-sdk/client-s3");
// const { upload } = require("./uploader");

const s3 = new S3Client({
  region: process.env.AWS_REGION || "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

async function initMultipart({ bucket, key, contentType, metadata }) {
  if (!bucket || !key || !contentType)
    throw new Error("bucket, key, contentType required");
  console.log("Initializing multipart upload for key:", key);
  const out = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ACL: "public-read",
      Metadata: {
        "content-id": String(metadata?.["content-id"] || ""),
        "owner-id": String(metadata?.["owner-id"] || ""),
        "teaser-index": String(metadata?.["teaser-index"] || ""),
      },
    })
  );
  return { uploadId: out.UploadId, key };
}

async function uploadPartRange({
  bucket,
  key,
  uploadId,
  partNumber,
  localPath,
  start,
  end,
}) {
  console.log(
    `Uploading part ${partNumber} (bytes ${start}-${end}) for key: ${key}`
  );
  // stream only the requested byte range
  const stream = fs.createReadStream(localPath, {
    start,
    end, // inclusive
    highWaterMark: 1024 * 1024, // 1MB internal buffer
  });

  const out = await s3.send(
    new UploadPartCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
      Body: stream,
    })
  );
  // ETag returned in headers
  return { ETag: out.ETag?.replaceAll('"', ""), PartNumber: partNumber };
}

async function completeMultipart({ bucket, key, uploadId, parts }) {
  console.log(`Completing multipart upload for key: ${key}`);
  const sorted = parts
    .filter((p) => p && p.PartNumber && p.ETag)
    .sort((a, b) => a.PartNumber - b.PartNumber);

  const out = await s3.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: sorted },
      ACL: "public-read",
    })
  );
  return { bucket: bucket, key: key, location: out.Location };
}

async function abortMultipart({ bucket, key, uploadId }) {
  await s3.send(
    new AbortMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
    })
  );
  return { ok: true };
}

/**
 * Server-side multipart upload from a LOCAL FILE (constant memory).
 * - Streams byte ranges per part (no Buffer in RAM)
 * - Limits concurrency for low-RAM instances
 */
async function uploadLocalFileMultipart({
  bucket,
  key,
  localPath,
  contentType,
  metadata, // { "content-id": ..., "owner-id": ... }
  partSize = 64 * 1024 * 1024, // 64MB
  concurrency = 10, // keep 1–2 on small EC2
}) {
  if (!bucket || !key || !localPath || !contentType) {
    throw new Error("bucket, key, localPath, contentType required");
  }

  const stat = fs.statSync(localPath);
  const totalBytes = stat.size;
  const totalParts = Math.max(1, Math.ceil(totalBytes / partSize));

  const { uploadId } = await initMultipart({
    bucket,
    key,
    contentType,
    metadata,
  });

  let next = 1;
  const results = [];
  const workers = Array.from(
    { length: Math.min(concurrency, totalParts) },
    async () => {
      while (true) {
        const pn = next++;
        if (pn > totalParts) break;

        const start = (pn - 1) * partSize;
        const end = Math.min(start + partSize, totalBytes) - 1; // inclusive

        let attempt = 0,
          done = false;
        while (!done && attempt < 3) {
          attempt++;
          try {
            const r = await uploadPartRange({
              bucket,
              key,
              uploadId,
              partNumber: pn,
              localPath,
              start,
              end,
            });
            results[pn - 1] = r;
            done = true;
          } catch (err) {
            if (attempt >= 3) {
              // abort the whole upload if a part repeatedly fails
              try {
                await abortMultipart({ bucket, key, uploadId });
              } catch {}
              throw err;
            }
            await new Promise((r) => setTimeout(r, 1000 * attempt));
          }
        }
      }
    }
  );

  await Promise.all(workers);
  return completeMultipart({ bucket, key, uploadId, parts: results });
}

async function uploadStreamDirectToS3({
  bucket,
  key,
  stream, // Readable stream
  contentType,
  metadata,
  acl = "public-read",
  partSize = 10 * 1024 * 1024, // 10MB (must be >= 5MB for multipart parts)
  queueSize = 2, // concurrency (keep low on small EC2)
}) {
  if (!bucket || !key || !stream || !contentType) {
    throw new Error("bucket, key, stream, contentType required");
  }

  // PassThrough keeps stream flowing even if underlying source is req
  const body = new PassThrough();
  stream.pipe(body);

  const uploader = new Upload({
    client: s3,
    params: {
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ACL: acl,
      Metadata: {
        "content-id": String(metadata?.["content-id"] || ""),
        "owner-id": String(metadata?.["owner-id"] || ""),
        "teaser-index": String(metadata?.["teaser-index"] || ""),
      },
    },
    queueSize,
    partSize,
    leavePartsOnError: false, // auto-abort multipart if failure
  });

  // Optional: progress callback
  // uploader.on("httpUploadProgress", (p) => console.log("progress:", p));

  const out = await uploader.done();

  return {
    bucket,
    key,
    location: out?.Location,
    etag: out?.ETag?.replaceAll?.('"', "") || out?.ETag,
  };
}

module.exports = {
  // low-level helpers (kept exported if you still need them)
  initMultipart,
  uploadPartRange,
  completeMultipart,
  abortMultipart,
  // high-level
  uploadLocalFileMultipart,
  uploadStreamDirectToS3,
};
