// controllers/upload.controller.js
const {
  buildKey,
  initMultipart,
  presignPart,
  completeMultipart,
  abortMultipart,
  listParts,
} = require("../utils/s3Multipart");

function getUuidFromHeader(req, res) {
  // Express lowercases header keys
  const uuid = req.headers["uuid"];
  if (!uuid || typeof uuid !== "string") return null;
  return uuid.trim();
}

exports.init = async (req, res) => {
  console.log("Upload Init Request Body:", req.body);
  try {
    const {
      filename,
      contentType,
      kind, // "content" | "thumbnail" | "teaser"
      size,
      playlist_id, // optional
      teaser_index, // optional (needed for teaser)
      timestamp, // optional (client can pass, else server will create)
      content_id,
    } = req.body;

    const uuid = req.headers["uuid"];
    if (!uuid) {
      return res.status(401).json({
        status: false,
        message: "uuid header missing",
      });
    }

    if (!filename) {
      return res
        .status(400)
        .json({ status: false, message: "filename required" });
    }

    if (!kind) {
      return res.status(400).json({ status: false, message: "kind required" });
    }

    // ✅ Use server-generated timestamp by default so all keys can share it
    const ts = Number(timestamp) || Date.now();

    // ✅ For teaser, index matters
    const teaserIndex =
      teaser_index !== undefined && teaser_index !== null
        ? Number(teaser_index)
        : 0;

    // ✅ Build S3 key using your legacy path structure
    const key = buildKey({
      uuid,
      kind,
      playlistId: playlist_id || null,
      timestamp: ts,
      filename,
      contentType,
      teaserIndex,
    });

    const out = await initMultipart({
      key,
      contentType,
      metadata: {
        "owner-id": String(uuid),
        kind: String(kind),
        size: String(size || ""),
        "playlist-id": String(playlist_id || ""),
        "teaser-index": String(Number.isFinite(teaserIndex) ? teaserIndex : 0),
        "client-filename": String(filename),
        "content-id": String(content_id || ""),
      },
    });

    // ✅ Return timestamp so client can reuse the same one for all files in same publish
    return res.json({
      status: true,
      ...out,
      timestamp: ts,
    });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
};

exports.presignPart = async (req, res) => {
  try {
    const { key, uploadId, partNumber } = req.body;

    if (!key || !uploadId || !partNumber) {
      return res
        .status(400)
        .json({ status: false, message: "key, uploadId, partNumber required" });
    }

    const out = await presignPart({ key, uploadId, partNumber });
    return res.json({ status: true, ...out });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
};

exports.complete = async (req, res) => {
  try {
    const { key, uploadId, parts } = req.body;

    if (!key || !uploadId || !Array.isArray(parts) || parts.length === 0) {
      return res
        .status(400)
        .json({ status: false, message: "key, uploadId, parts[] required" });
    }

    const out = await completeMultipart({ key, uploadId, parts });
    return res.json({ status: true, ...out });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
};

exports.abort = async (req, res) => {
  try {
    const { key, uploadId } = req.body;

    if (!key || !uploadId) {
      return res
        .status(400)
        .json({ status: false, message: "key, uploadId required" });
    }

    const out = await abortMultipart({ key, uploadId });
    return res.json({ status: true, ...out });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
};

exports.listParts = async (req, res) => {
  try {
    const { key, uploadId } = req.body;

    if (!key || !uploadId) {
      return res
        .status(400)
        .json({ status: false, message: "key, uploadId required" });
    }

    const parts = await listParts({ key, uploadId });
    return res.json({ status: true, parts });
  } catch (e) {
    return res.status(500).json({ status: false, message: e.message });
  }
};
