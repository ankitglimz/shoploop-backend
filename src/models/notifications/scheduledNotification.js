const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const ScheduledNotification = sequelize.define(
  "scheduled_notification",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(120),
      allowNull: true,
    },
    body: {
      type: DataTypes.STRING(512),
      allowNull: true,
    },
    data: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    send_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    audience: {
      type: DataTypes.ENUM("all", "creators", "viewers", "uuid_list"),
      allowNull: false,
      defaultValue: "all",
    },
    platform: {
      type: DataTypes.ENUM("all", "android", "ios", "web"),
      allowNull: false,
      defaultValue: "all",
    },
    uuid_list: {
      type: DataTypes.JSONB, // array of uuids when audience=uuid_list
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "processing", "sent", "canceled", "failed"),
      allowNull: false,
      defaultValue: "pending",
    },
    created_by_uuid: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "user", key: "uuid" },
      onUpdate: "CASCADE",
      onDelete: "SET NULL",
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
  },
  {
    tableName: "scheduled_notifications",
    timestamps: true,
    underscored: true,
  }
);

module.exports = ScheduledNotification;
