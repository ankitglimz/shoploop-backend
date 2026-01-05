const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const Orders = sequelize.define(
  "orders",
  {
    order_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true, // Auto-incrementing like ID
    },
    razorpay_order_id: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    apple_original_transaction_id: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    google_purchase_token: {
      type: DataTypes.TEXT,
      allowNull: true,
      unique: true,
    },
    google_order_id: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    google_product_id: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    google_package_name: {
      type: DataTypes.TEXT,
      allowNull: true,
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
    status: {
      type: DataTypes.ENUM(
        "initiated",
        "pending",
        "processing",
        "successful",
        "cancelled",
        "failed",
        "refunded"
      ),
      allowNull: false,
      defaultValue: "initiated",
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
    tableName: "orders",
    timestamps: true,
    underscored: true,
  }
);

module.exports = Orders;
