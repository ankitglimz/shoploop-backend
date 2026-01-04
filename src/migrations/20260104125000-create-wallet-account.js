"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("wallet_account", {
      wallet_account_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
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
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: "INR",
      },
      balance_cents: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      status: {
        type: Sequelize.ENUM("active", "frozen", "closed"),
        allowNull: false,
        defaultValue: "active",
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

    await queryInterface.addIndex("wallet_account", ["uuid", "currency"], {
      unique: true,
      name: "wallet_account_uuid_currency_unique",
    });
    await queryInterface.addIndex("wallet_account", ["user_id"]);
    await queryInterface.addIndex("wallet_account", ["status"]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface
      .removeIndex("wallet_account", "wallet_account_uuid_currency_unique")
      .catch(() => {});
    await queryInterface.removeIndex("wallet_account", ["user_id"]).catch(() => {});
    await queryInterface.removeIndex("wallet_account", ["status"]).catch(() => {});
    await queryInterface.dropTable("wallet_account");

    // Cleanup ENUM type in Postgres
    await queryInterface.sequelize
      .query('DROP TYPE IF EXISTS "enum_wallet_account_status";')
      .catch(() => {});
  },
};
