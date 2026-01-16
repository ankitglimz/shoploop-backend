const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Users = sequelize.define(
  "user",
  {
    user_id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    mobile_no: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
      validate: {
        notEmpty: true,
      },
    },
    firebase_uid: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    google_sub: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    apple_sub: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    email: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },
    username: {
      type: DataTypes.STRING,
      allowNull: true,
      unique: true,
    },
    is_creator: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    is_deleted: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
    otp_verified: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    login_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    total_spent_time: {
      type: DataTypes.BIGINT,
      defaultValue: 0,
    },
  },
  {
    tableName: "user",
    timestamps: true,
    underscored: true,
  }
);

module.exports = Users;
