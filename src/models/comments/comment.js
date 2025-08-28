const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Comment = sequelize.define(
  "comments",
  {
    comment_id: {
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
      allowNull: false,
      references: {
        model: "content",
        key: "content_id",
      },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    comment: {
      type: DataTypes.TEXT,
      allowNull: false,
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
    tableName: "comments",
    timestamps: true,
    underscored: true,
  }
);

module.exports = Comment;
