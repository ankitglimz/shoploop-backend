"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("orders", {
      order_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },

      razorpay_order_id: {
        type: Sequelize.TEXT,
        allowNull: true,
        unique: true,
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

      content_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "content", key: "content_id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      playlist_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: "playlist", key: "playlist_id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      status: {
        type: Sequelize.ENUM(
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

    // Optional helpful indexes
    await queryInterface.addIndex("orders", ["user_id"]);
    await queryInterface.addIndex("orders", ["content_id"]);
    await queryInterface.addIndex("orders", ["playlist_id"]);
    await queryInterface.addIndex("orders", ["status"]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeIndex("orders", ["status"]).catch(() => {});
    await queryInterface.removeIndex("orders", ["content_id"]).catch(() => {});
    await queryInterface.removeIndex("orders", ["playlist_id"]).catch(() => {});
    await queryInterface.removeIndex("orders", ["user_id"]).catch(() => {});
    await queryInterface.dropTable("orders");

    // Cleanup ENUM type in Postgres (safe no-op elsewhere)
    // The auto-generated type name follows this pattern:
    await queryInterface.sequelize
      .query('DROP TYPE IF EXISTS "enum_orders_status";')
      .catch(() => {});
  },
};
