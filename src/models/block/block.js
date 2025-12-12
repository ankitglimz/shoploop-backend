const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Block = sequelize.define(
  "Block",
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },

    blocker_uuid: { type: DataTypes.UUID, allowNull: false },
    blocked_uuid: { type: DataTypes.UUID, allowNull: true },

    block_type: {
      type: DataTypes.ENUM("USER", "CREATOR", "CONTENT"),
      allowNull: false,
    },
    blocked_content_id: { type: DataTypes.BIGINT, allowNull: true },

    reason: { type: DataTypes.STRING(255), allowNull: true },
    created_at: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  {
    tableName: "blocks",
    timestamps: false,
    indexes: [
      { fields: ["blocker_uuid"] },
      { fields: ["blocked_uuid"] },
      { fields: ["blocked_content_id"] },
      {
        unique: true,
        fields: [
          "blocker_uuid",
          "blocked_uuid",
          "block_type",
          "blocked_content_id",
        ],
      },
    ],
  }
);

module.exports = Block;
