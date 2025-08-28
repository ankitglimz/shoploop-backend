// utils/s3Upload.js
const { PutObjectCommand } = require("@aws-sdk/client-s3");
const s3 = require("../config/s3Client");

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

function publicS3Url({ bucket, region, key }) {
  return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
}

module.exports = { uploadBufferToS3, publicS3Url };
