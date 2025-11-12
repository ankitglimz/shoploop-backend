"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("scheduled_notifications").catch(() => null);
    if (!table) {
      await queryInterface.createTable("scheduled_notifications", {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
        },
        title: {
          type: Sequelize.STRING(120),
          allowNull: true,
        },
        body: {
          type: Sequelize.STRING(512),
          allowNull: true,
        },
        data: {
          type: Sequelize.JSONB,
          allowNull: true,
        },
        send_at: {
          type: Sequelize.DATE,
          allowNull: false,
        },
        audience: {
          type: Sequelize.ENUM("all", "creators", "viewers", "uuid_list"),
          allowNull: false,
          defaultValue: "all",
        },
        platform: {
          type: Sequelize.ENUM("all", "android", "ios", "web"),
          allowNull: false,
          defaultValue: "all",
        },
        uuid_list: {
          type: Sequelize.JSONB,
          allowNull: true,
        },
        status: {
          type: Sequelize.ENUM("pending", "processing", "sent", "canceled", "failed"),
          allowNull: false,
          defaultValue: "pending",
        },
        created_by_uuid: {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: "user", key: "uuid" },
          onUpdate: "CASCADE",
          onDelete: "SET NULL",
        },
        created_at: {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: Sequelize.fn("NOW"),
        },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: Sequelize.fn("NOW"),
        },
      });
      await queryInterface.addIndex("scheduled_notifications", ["status", "send_at"]);
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("scheduled_notifications").catch(() => {});
  },
};
