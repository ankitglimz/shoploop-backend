// utils/s3Multipart.js
const path = require("path");
const {
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
  ListPartsCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { s3Client } = require("../config/s3Client"); // ✅ use s3Client consistently

const BUCKET = process.env.AWS_S3_BUCKET;
const PRESIGN_EXPIRES = Number(process.env.S3_PRESIGN_EXPIRES || 900); // 15 min

function safeName(name) {
  return String(name || "file")
    .replace(/[^\w.\-]/g, "_")
    .slice(0, 120);
}

/**
 * Minimal extension picker to match your pickExtension behavior.
 * Prefer filename ext; fallback to mimetype mapping.
 * Returns ".mp4" (with leading dot) or "".
 */
function pickExtension(mimetype, originalname) {
  const extFromName = path.extname(originalname || "");
  if (extFromName) return extFromName;

  const map = {
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/x-matroska": ".mkv",
    "video/webm": ".webm",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
  };
  return map[mimetype] || "";
}

/**
 * ✅ Build S3 key EXACTLY like your current uploadContent()
 *
 * @param {Object} p
 * @param {string} p.uuid
 * @param {"content"|"thumbnail"|"teaser"} p.kind
 * @param {string|number|null} [p.playlistId]
 * @param {number} [p.timestamp] - Date.now() from caller or default here
 * @param {string} [p.filename] - original name
 * @param {string} [p.contentType] - mimetype
 * @param {number} [p.teaserIndex] - required for teasers when multiple
 */
function buildKey({
  uuid,
  kind,
  playlistId = null,
  timestamp = Date.now(),
  filename,
  contentType,
  teaserIndex = 0,
}) {
  if (!uuid) throw new Error("uuid required for key generation");
  if (!kind) throw new Error("kind required for key generation");

  const ext = pickExtension(contentType, filename);

  // normalize playlistId truthy
  const hasPlaylist = !!playlistId;

  if (kind === "content") {
    return hasPlaylist
      ? `content/${uuid}/Playlist/${playlistId}/${timestamp}${ext}`
      : `content/${uuid}/${timestamp}${ext}`;
  }

  if (kind === "thumbnail") {
    return hasPlaylist
      ? `thumbnail/${uuid}/Playlist/${playlistId}/${timestamp}${ext}`
      : `thumbnail/${uuid}/${timestamp}${ext}`;
  }

  if (kind === "teaser") {
    // teaser needs index suffix _i
    const i = Number(teaserIndex || 0);
    return hasPlaylist
      ? `teaser/${uuid}/Playlist/${playlistId}/${timestamp}_${i}${ext}`
      : `teaser/${uuid}/${timestamp}_${i}${ext}`;
  }

  // fallback (shouldn't normally happen)
  return `uploads/${uuid}/${kind}/${timestamp}-${safeName(filename || "file")}`;
}

async function initMultipart({ key, contentType, metadata }) {
  if (!BUCKET) throw new Error("AWS_S3_BUCKET missing");

  const cmd = new CreateMultipartUploadCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType || "application/octet-stream",
    Metadata: metadata || undefined,
  });

  const out = await s3Client.send(cmd);
  return { key, uploadId: out.UploadId };
}

async function presignPart({ key, uploadId, partNumber }) {
  const cmd = new UploadPartCommand({
    Bucket: BUCKET,
    Key: key,
    UploadId: uploadId,
    PartNumber: Number(partNumber),
  });

  const url = await getSignedUrl(s3Client, cmd, { expiresIn: PRESIGN_EXPIRES });
  return { url };
}

async function completeMultipart({ key, uploadId, parts }) {
  const normalized = (parts || [])
    .map((p) => ({
      PartNumber: Number(p.partNumber ?? p.PartNumber),
      ETag: p.etag ?? p.ETag,
    }))
    .filter((p) => p.PartNumber && p.ETag)
    .sort((a, b) => a.PartNumber - b.PartNumber);

  if (normalized.length === 0) throw new Error("No valid parts provided");

  const cmd = new CompleteMultipartUploadCommand({
    Bucket: BUCKET,
    Key: key,
    UploadId: uploadId,
    MultipartUpload: { Parts: normalized },
  });

  const out = await s3Client.send(cmd);
  return { key, location: out.Location, etag: out.ETag };
}

async function abortMultipart({ key, uploadId }) {
  const cmd = new AbortMultipartUploadCommand({
    Bucket: BUCKET,
    Key: key,
    UploadId: uploadId,
  });

  await s3Client.send(cmd);
  return { aborted: true };
}

async function listParts({ key, uploadId }) {
  const cmd = new ListPartsCommand({
    Bucket: BUCKET,
    Key: key,
    UploadId: uploadId,
  });

  const out = await s3Client.send(cmd);
  return out.Parts || [];
}

module.exports = {
  buildKey,
  initMultipart,
  presignPart,
  completeMultipart,
  abortMultipart,
  listParts,
  pickExtension, // optional export
};
