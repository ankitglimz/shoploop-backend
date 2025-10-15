const {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const s3 = new S3Client({
  region: process.env.AWS_REGION || "ap-south-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  // useAccelerateEndpoint: true, // enable if S3 Transfer Acceleration is turned on for the bucket
});

async function initMultipart({ bucket, key, contentType, metadata }) {
  if (!bucket || !contentType || !metadata) {
    throw new Error("bucket, filename, contentType required");
  }
  const out = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ACL: "public-read",
      Metadata: {
        "content-id": String(metadata?.["content-id"] || ""),
        "owner-id": String(metadata?.["owner-id"] || ""),
      },
      // ACL: "public-read", // optional
    })
  );
  return { uploadId: out.UploadId, key };
}

async function getPresignedPartUrl(
  bucket,
  key,
  uploadId,
  partNumber,
  expiresIn = 600
) {
  if (!bucket || !key || !uploadId || !partNumber) {
    throw new Error("bucket, key, uploadId, partNumber required");
  }
  const cmd = new UploadPartCommand({
    Bucket: bucket,
    Key: key,
    UploadId: uploadId,
    PartNumber: Number(partNumber),
    ACL: "public-read",
  });
  return getSignedUrl(s3, cmd, { expiresIn });
}

async function completeMultipart(bucket, key, uploadId, parts) {
  if (
    !bucket ||
    !key ||
    !uploadId ||
    !Array.isArray(parts) ||
    parts.length === 0
  ) {
    throw new Error("bucket, key, uploadId, parts[] required");
  }

  // normalize + dedupe + sort
  const normalizedMap = new Map();
  for (const p of parts) {
    const pn = Number(p.PartNumber);
    const etag = String(p.ETag || "").replaceAll('"', "");
    if (!pn || !etag) continue;
    normalizedMap.set(pn, { ETag: etag, PartNumber: pn });
  }
  const sorted = Array.from(normalizedMap.values()).sort(
    (a, b) => a.PartNumber - b.PartNumber
  );

  const out = await s3.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: sorted },
      ACL: "public-read",
    })
  );

  return { bucket: out.Bucket, key: out.Key, location: out.Location };
}

async function abortMultipart({ bucket, key, uploadId }) {
  if (!bucket || !key || !uploadId) {
    throw new Error("bucket, key, uploadId required");
  }
  await s3.send(
    new AbortMultipartUploadCommand({
      Bucket: bucket,
      Key: key,
      UploadId: uploadId,
    })
  );
  return { ok: true };
}

module.exports = {
  initMultipart,
  getPresignedPartUrl,
  completeMultipart,
  abortMultipart,
};
