const { Sequelize } = require("sequelize");
const env = process.env.NODE_ENV || "development";
const config = require("../config/config")[env];

// Initialize Sequelize with the database config
const sequelize = new Sequelize(
  config.database,
  config.username,
  config.password,
  {
    host: config.host,
    port: config.port,
    dialect: config.dialect,
    logging: false,
  }
);

// Test database connection
async function testConnection() {
  try {
    // console.log(sequelize);
    await sequelize.authenticate();
    console.log("Database connection has been established successfully.");
  } catch (error) {
    console.error("Unable to connect to the database:", error.message || error);
    process.exit(1); // Exit process with failure if connection fails
  }
}

testConnection();

module.exports = sequelize;
