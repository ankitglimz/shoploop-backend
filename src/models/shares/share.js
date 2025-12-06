const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Share = sequelize.define(
  "shares",
  {
    share_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true, // Auto-incrementing like ID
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
      allowNull: true,
      references: {
        model: "content",
        key: "content_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    creator_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: "creator",
        key: "creator_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    wishlist_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: "wishlist",
        key: "wishlist_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    playlist_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: "playlist",
        key: "playlist_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    teaser_id: {
      type: DataTypes.BIGINT,
      allowNull: true,
      references: {
        model: "content_teasers",
        key: "id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "shares",
    timestamps: true,
    underscored: true,
  }
);

module.exports = Share;
