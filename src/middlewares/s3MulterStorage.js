const multer = require("multer");
const fs = require("fs");
const path = require("path");

// Configure Multer Storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const user_id = req.params.user_id; // Use query parameters or adapt to your route
    const dir = path.join(__dirname, "..", "uploads", "creators", creator_id);
    fs.mkdir(dir, { recursive: true }, (error) => cb(error, dir));
  },
  filename: function (req, file, cb) {
    cb(null, `${file.originalname}`);
  },
});

const upload = multer({ storage: storage });

module.exports = upload;
