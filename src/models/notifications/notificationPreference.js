const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const NotificationPreference = sequelize.define(
  "notification_preference",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    user_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "user", key: "uuid" },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
      unique: true,
    },
    push_enabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    quiet_hours_start: {
      type: DataTypes.TIME,
      allowNull: true,
    },
    quiet_hours_end: {
      type: DataTypes.TIME,
      allowNull: true,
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
    tableName: "notification_preferences",
    timestamps: true,
    underscored: true,
  }
);

module.exports = NotificationPreference;
