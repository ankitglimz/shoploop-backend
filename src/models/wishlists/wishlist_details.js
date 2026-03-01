const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const WishlistDetails = sequelize.define(
  "wishlist_details",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    wishlist_id: {
      type: DataTypes.INTEGER,
      references: {
        model: "wishlist",
        key: "wishlist_id",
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
    updated_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "wishlist_details",
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ["wishlist_id", "content_id"],
      },
    ],
  }
);

module.exports = WishlistDetails;
