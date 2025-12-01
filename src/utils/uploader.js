const { PutObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3Client");
const {
  initMultipart,
  getPresignedPartUrl,
  completeMultipart,
  abortMultipart,
} = require("../utils/s3Upload");

const MIN_PART_SIZE = 5 * 1024 * 1024; // 5MB (S3 minimum)
const PART_SIZE = 8 * 1024 * 1024; // 10MB
const CONCURRENCY = 16; // tweak 8–16

let current = {
  uploadId: null,
  key: null,
  total: 0,
  uploaded: 0,
  aborted: false,
};

async function uploadBufferPutObject({ bucket, key, buffer, contentType }) {
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ...(contentType ? { ContentType: contentType } : {}),
      ACL: "public-read",
      // ACL: "public-read",
    })
  );
  return { ok: true, key, bucket, location: `s3://${bucket}/${key}` };
}

async function uploadPart(bucket, file, pn) {
  const start = (pn - 1) * PART_SIZE;
  const end = Math.min(start + PART_SIZE, file.length);
  const blob = file.slice(start, end);
  const current_key = current.key;
  const current_uploadId = current.uploadId;
  const url = await getPresignedPartUrl(
    bucket,
    current_key,
    current_uploadId,
    pn
  );
  const resp = await fetch(url, { method: "PUT", body: blob });

  if (!resp.ok) throw new Error(`Part ${pn} failed with ${resp.status}`);
  const etag = (resp.headers.get("ETag") || "").replaceAll('"', "");
  return { ETag: etag, PartNumber: pn };
}

async function upload({ bucket, key, body, contentType, contentId, uuid }) {
  current = {
    uploadId: null,
    key: null,
    total: body.size,
    uploaded: 0,
    aborted: false,
  };
  try {
    // 1) init
    console.log("Init multipart....");
    const init = await initMultipart({
      bucket,
      key,
      contentType,
      metadata: { "content-id": String(contentId), "owner-id": uuid },
    });
    current.uploadId = init.uploadId;
    current.key = init.key;
    console.log(`uploadId=${current.uploadId}, key=${current.key}`);

    // 2) schedule parts
    const totalParts = Math.ceil(body.length / PART_SIZE);
    console.log(
      `Total parts: ${totalParts} (partSize=${PART_SIZE / (1024 * 1024)}MB)`
    );

    let nextPart = 1;
    const parts = [];
    const workers = Array.from(
      { length: Math.min(CONCURRENCY, totalParts) },
      async () => {
        while (!current.aborted && nextPart <= totalParts) {
          const pn = nextPart++;
          // simple per-part retry (up to 3)
          let attempt = 0,
            done = false,
            result = null;
          while (!done && attempt < 3) {
            attempt++;
            try {
              result = await uploadPart(bucket, body, pn);
              done = true;
            } catch (err) {
              console.log(`Retry part ${pn}, attempt ${attempt}: ${err}`);
              if (attempt >= 3) throw err;
              await new Promise((r) => setTimeout(r, 1000 * attempt));
            }
          }
          parts.push(result);
        }
      }
    );

    await Promise.all(workers);

    if (current.aborted) {
      el("status").textContent = "Aborted.";
      log("Upload aborted.");
      return;
    }

    // 3) complete
    console.log("Completing multipart...");
    const out = await completeMultipart(
      bucket,
      current.key,
      current.uploadId,
      parts
    );
    console.log("Done: " + JSON.stringify(out, null, 2));
  } catch (e) {
    console.log("ERROR: " + e.message);
    // try to abort if we had an uploadId
    if (current.uploadId && current.key && !current.aborted) {
      try {
        await abortMultipart(base, current.key, current.uploadId);
        console.log("Aborted on error.");
      } catch (_) {}
    }
  }
}

function publicS3Url(key) {
  return `https://glimz-output.s3.ap-south-1.amazonaws.com/${key}`;
}

function publicS3UrlThumbnail(key) {
  return `https://glimz-input.s3.ap-south-1.amazonaws.com/${key}`;
}

function publicS3UrlProfile(key) {
  return `https://glimz-input.s3.ap-south-1.amazonaws.com/${key}`;
}

module.exports = {
  upload,
  publicS3Url,
  publicS3UrlThumbnail,
  publicS3UrlProfile,
};
