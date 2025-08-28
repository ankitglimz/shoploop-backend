const crypto = require("crypto");
// Function to Generate Unique 4-digit OTP
exports.generateUniqueOTP = function () {
  return Math.floor(1000 + Math.random() * 9000).toString();
};

// Generate Unique Code
// exports.generateUniqueCode = function (length = 32) {
//   const characters = process.env.UNIQUECODE;
//   let result = "";
//   const charactersLength = characters.length;
//   for (let i = 0; i < length; i++) {
//     const randomIndex = Math.floor(Math.random() * charactersLength);
//     result += characters.charAt(randomIndex);
//   }
//   return result;
// };

exports.generateUniqueCode = function () {
  // Use built-in if available (Node 16.14+)
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  // Fallback: manual v4 from random bytes
  const b = crypto.randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10
  const hex = b.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
    12,
    16
  )}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
