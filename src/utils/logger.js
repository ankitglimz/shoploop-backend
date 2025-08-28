const fs = require("fs");
const path = require("path");

const logsDir = path.join(__dirname, "../logs");
const logFilePath = path.join(logsDir, "error.log");

// Function to ensure the logs directory exists
const ensureLogsDirectoryExists = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

// Ensure the logs directory exists
ensureLogsDirectoryExists(logsDir);

const logger = {
  logError: (error) => {
    const timestamp = new Date().toISOString();

    // Extract the error type
    const errorType = error.name || "Error";

    // Extract the stack trace to get the file name and line number
    const stack = error.stack ? error.stack.split("\n") : [];
    const location = stack.length > 1 ? stack[1].trim() : "Unknown location";

    const logMessage = `${timestamp} - ERROR: ${error.message} - Type: ${errorType} - Location: ${location}\n`;
    fs.appendFileSync(logFilePath, logMessage, { encoding: "utf8" });
    // console.log(logMessage);
  },
};

module.exports = logger;
