const express = require("express");
const https = require("https");
const fs = require("fs");
require("./models/index");
require("dotenv").config();
const bodyParser = require("body-parser");
const apiRoutes = require("./routes/apiRoutes");

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(bodyParser.json());
app.use("/api", apiRoutes);

app.get("/api/health-check", (req, res) => {
  res.send({ message: "health-check" });
});

app.listen(3000, () => {
  console.log(`App listening on port 3000 with HTTPS!`);
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send("Something broke!");
});
