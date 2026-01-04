const express = require("express");
const https = require("https");
const fs = require("fs");
require("./models/index");
require("dotenv").config();
const cors = require("cors");
const bodyParser = require("body-parser");
const apiRoutes = require("./routes/apiRoutes");
const swaggerRoutes = require("./routes/swaggerRoutes");
const ordersWebhook = require("./controllers/orderWebhook");
const { startNotificationScheduler } = require("./utils/notificationScheduler");
const cron = require("node-cron");
const runSync = require("./cron/esSyncJob");

const app = express();
const port = process.env.PORT || 3000;

// OR custom CORS for more security
app.use(
  cors({
    origin: ["https://www.glimznow.com", "http://localhost:3000"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "auth_token", "uuid", "Idempotency-Key"],
    credentials: true, // only if you use cookies
  })
);

// ✅ Handle preflight
// app.options("*", cors());
// app.use(
//   cors({
//     origin: [
//       "http://localhost:3000",
//       "https://www.glimznow.com/",
//       "http://api-dev.glimznow.com",
//     ], // allowed origins
//     methods: ["GET", "POST", "PUT", "DELETE"], // allowed methods
//     allowedHeaders: ["Content-Type", "auth_token", "uuid"], // headers you pass
//     credentials: true, // if you need cookies
//   })
// );

app.post(
  "/api/orders/razorpay/webhook",
  bodyParser.raw({ type: "*/*" }), // use raw body parser ONLY for this route
  ordersWebhook.handle
);

app.use(express.json());
app.use(bodyParser.json());
app.use((req, res, next) => {
  console.log("[REQ]", req.method, req.originalUrl);
  next();
});
app.use("/api", apiRoutes);
app.use("/api-docs", swaggerRoutes);

app.get("/api/health-check", (req, res) => {
  res.send({ message: "health-check" });
});

// app.js
app.use("/api", require("./routes/uploadRoute"));

// === Scheduler setup ===
let isSyncRunning = false;

cron.schedule("*/15 * * * *", async () => {
  if (isSyncRunning) {
    console.warn("Sync job still running – skipping this round.");
    return;
  }
  isSyncRunning = true;
  console.log(new Date().toISOString(), "Starting sync job");
  try {
    await runSync();
    console.log(new Date().toISOString(), "Sync job completed");
  } catch (err) {
    console.error(new Date().toISOString(), "Sync job error:", err);
    // optionally: send alert
  } finally {
    isSyncRunning = false;
  }
});
startNotificationScheduler();
app.listen(3000, () => {
  console.log(`App listening on port 3000 with HTTPS!`);
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send("Something broke!");
});

module.exports = app;
