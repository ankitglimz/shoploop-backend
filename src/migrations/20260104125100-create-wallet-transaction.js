"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("wallet_transaction", {
      wallet_transaction_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },
      wallet_account_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "wallet_account", key: "wallet_account_id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "user", key: "user_id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "user", key: "uuid" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      type: {
        type: Sequelize.ENUM("credit", "debit"),
        allowNull: false,
      },
      amount_cents: {
        type: Sequelize.BIGINT,
        allowNull: false,
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: "INR",
      },
      idempotency_key: {
        type: Sequelize.STRING(128),
        allowNull: true,
        unique: true,
      },
      status: {
        type: Sequelize.ENUM("pending", "posted", "failed", "reversed"),
        allowNull: false,
        defaultValue: "pending",
      },
      ref_type: {
        type: Sequelize.STRING,
        allowNull: true,
      },
      ref_id: {
        type: Sequelize.STRING,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    });

    await queryInterface.addIndex("wallet_transaction", ["wallet_account_id"]);
    await queryInterface.addIndex("wallet_transaction", ["uuid"]);
    await queryInterface.addIndex("wallet_transaction", ["idempotency_key"], {
      unique: true,
      name: "wallet_transaction_idempotency_key_unique",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface
      .removeIndex("wallet_transaction", "wallet_transaction_idempotency_key_unique")
      .catch(() => {});
    await queryInterface.removeIndex("wallet_transaction", ["wallet_account_id"]).catch(() => {});
    await queryInterface.removeIndex("wallet_transaction", ["uuid"]).catch(() => {});
    await queryInterface.dropTable("wallet_transaction");

    await queryInterface.sequelize
      .query('DROP TYPE IF EXISTS "enum_wallet_transaction_type";')
      .catch(() => {});
    await queryInterface.sequelize
      .query('DROP TYPE IF EXISTS "enum_wallet_transaction_status";')
      .catch(() => {});
  },
};
