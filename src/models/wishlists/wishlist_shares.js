const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const WishlistShares = sequelize.define(
  "wishlist_shares",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    wishlist_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "wishlist",
        key: "wishlist_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    share_token: {
      type: DataTypes.TEXT,
      allowNull: false,
      unique: true,
    },
    is_active: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    created_by_uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: "user",
        key: "uuid",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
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
    tableName: "wishlist_shares",
    timestamps: true,
    underscored: true,
  }
);

module.exports = WishlistShares;
