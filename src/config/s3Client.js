// Import the necessary modules from AWS SDK v3
const { S3Client } = require("@aws-sdk/client-s3");

// Create an instance of the S3Client
const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

module.exports = s3Client;
