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
  }
);

module.exports = WhishlistDetails;
