const { DataTypes } = require("sequelize");
const sequelize = require("../index");

const WalletTransaction = sequelize.define(
  "wallet_transaction",
  {
    wallet_transaction_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
      allowNull: false,
    },
    wallet_account_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "wallet_account", key: "wallet_account_id" },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: "user", key: "user_id" },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    uuid: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "user", key: "uuid" },
      onUpdate: "CASCADE",
      onDelete: "CASCADE",
    },
    type: {
      type: DataTypes.ENUM("credit", "debit"),
      allowNull: false,
    },
    amount_cents: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: "INR",
    },
    idempotency_key: {
      type: DataTypes.STRING(128),
      allowNull: true,
      unique: true,
    },
    status: {
      type: DataTypes.ENUM("pending", "posted", "failed", "reversed"),
      allowNull: false,
      defaultValue: "pending",
    },
    ref_type: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    ref_id: {
      type: DataTypes.STRING,
      allowNull: true,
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
    tableName: "wallet_transaction",
    timestamps: true,
    underscored: true,
  }
);

module.exports = WalletTransaction;
