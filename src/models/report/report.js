const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Report = sequelize.define(
  "Report",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },

    reporter_uuid: { type: DataTypes.UUID, allowNull: false },
    reported_uuid: { type: DataTypes.UUID, allowNull: true },

    content_id: { type: DataTypes.BIGINT, allowNull: true },
    comment_id: { type: DataTypes.BIGINT, allowNull: true },

    report_type: {
      type: DataTypes.ENUM("CONTENT", "COMMENT", "USER", "CREATOR"),
      allowNull: false,
    },
    category: {
      type: DataTypes.ENUM("ABUSE", "SPAM", "COPYRIGHT", "NSFW", "MISLEADING"),
      allowNull: false,
    },

    description: { type: DataTypes.TEXT, allowNull: true },
    evidence: { type: DataTypes.JSONB, allowNull: true },

    status: {
      type: DataTypes.ENUM("PENDING", "REVIEWED", "ACTION_TAKEN", "REJECTED"),
      defaultValue: "PENDING",
    },

    admin_notes: { type: DataTypes.TEXT, allowNull: true },

    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    resolved_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: "reports",
    timestamps: false,
    indexes: [
      { fields: ["status"] },
      { fields: ["content_id"] },
      { fields: ["comment_id"] },
      { fields: ["reported_uuid"] },
      { fields: ["report_type"] },
      { fields: ["category"] },
      { fields: ["created_at"] },
    ],
  }
);

module.exports = Report;
