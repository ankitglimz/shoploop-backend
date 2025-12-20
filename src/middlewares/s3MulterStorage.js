const { PassThrough } = require("stream");
const { Upload } = require("@aws-sdk/lib-storage");
const { DeleteObjectCommand } = require("@aws-sdk/client-s3");

// reuse your existing S3 client (recommended)
const s3 = require("../config/s3Client");

// Make filenames safe
const safeName = (name = "") => String(name).replace(/[^a-zA-Z0-9._-]/g, "_");

function s3MulterStorage({
  bucket,
  prefix = "uploads",
  acl = "public-read", // set undefined if your bucket has ACLs disabled
  partSize = 10 * 1024 * 1024, // 10MB (>= 5MB for multipart parts)
  queueSize = 2,
  getKey, // optional: (req, file) => "path/in/bucket.ext"
  getMetadata, // optional: (req, file) => ({...})
} = {}) {
  if (!bucket) throw new Error("s3MulterStorage: bucket is required");

  return {
    async _handleFile(req, file, cb) {
      let key;

      try {
        key =
          typeof getKey === "function"
            ? getKey(req, file)
            : `${prefix}/${Date.now()}_${safeName(file.originalname)}`;

        const body = new PassThrough();
        file.stream.pipe(body);

        const metadata =
          typeof getMetadata === "function" ? getMetadata(req, file) || {} : {};

        const uploader = new Upload({
          client: s3,
          params: {
            Bucket: bucket,
            Key: key,
            Body: body,
            ContentType: file.mimetype,
            ...(acl ? { ACL: acl } : {}),
            Metadata: Object.fromEntries(
              Object.entries(metadata).map(([k, v]) => [
                String(k),
                String(v ?? ""),
              ])
            ),
          },
          partSize,
          queueSize,
          leavePartsOnError: false,
        });

        const out = await uploader.done();

        cb(null, {
          bucket,
          key,
          location: out.Location,
          etag: out.ETag?.replaceAll?.('"', "") || out.ETag,
          contentType: file.mimetype,
          originalname: file.originalname,
        });
      } catch (err) {
        // best-effort cleanup
        try {
          if (bucket && key) {
            await s3.send(
              new DeleteObjectCommand({ Bucket: bucket, Key: key })
            );
          }
        } catch (_) {}
        cb(err);
      }
    },

    async _removeFile(_req, file, cb) {
      try {
        if (file?.bucket && file?.key) {
          await s3.send(
            new DeleteObjectCommand({
              Bucket: file.bucket,
              Key: file.key,
            })
          );
        }
      } catch (_) {}
      cb(null);
    },
  };
}

module.exports = { s3MulterStorage };
