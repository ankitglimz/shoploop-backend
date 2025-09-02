const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Whishlist = sequelize.define(
  "whishlist",
  {
    whishlist_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true, // Auto-incrementing like ID
    },
    whishlist_name: {
      type: DataTypes.TEXT,
      allowNull: false,
      unique: "unique_whishlist_user", // 👈 part of composite unique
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
      unique: "unique_whishlist_user", // 👈 part of composite unique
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
    tableName: "whishlist",
    timestamps: true,
    underscored: true,
  }
);

module.exports = Whishlist;
