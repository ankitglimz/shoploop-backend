const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const PlaylistDetails = sequelize.define(
  "playlist_details",
  {
    playlist_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "playlist",
        key: "playlist_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    creator_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "creator",
        key: "creator_id",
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
    price: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    is_deleted: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "playlist_details",
    timestamps: true,
    underscored: true,
  }
);

module.exports = PlaylistDetails;
