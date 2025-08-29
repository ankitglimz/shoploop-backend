const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const WhishlistDetails = sequelize.define(
  "whishlist_details",
  {
    whishlist_id: {
      type: DataTypes.INTEGER,
      autoIncrement: true, // Auto-incrementing like ID
      references: {
        model: "whishlist",
        key: "whishlist_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "user",
        key: "user_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
      unique: "unique_user_content", // ✅ part of composite unique
    },
    uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "user",
        key: "uuid",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    content_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "content",
        key: "content_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
      unique: "unique_user_content", // ✅ part of composite unique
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
  },
  {
    tableName: "whishlist_details",
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ["user_id", "content_id"], // ✅ enforce uniqueness at DB level
      },
    ],
  }
);

module.exports = WhishlistDetails;
