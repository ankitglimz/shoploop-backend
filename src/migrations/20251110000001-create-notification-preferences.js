"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("notification_preferences").catch(() => null);
    if (!table) {
      await queryInterface.createTable("notification_preferences", {
        id: {
          type: Sequelize.INTEGER,
          autoIncrement: true,
          primaryKey: true,
        },
        user_uuid: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "user", key: "uuid" },
          onUpdate: "CASCADE",
          onDelete: "CASCADE",
          unique: true,
        },
        push_enabled: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        quiet_hours_start: {
          type: Sequelize.TIME,
          allowNull: true,
        },
        quiet_hours_end: {
          type: Sequelize.TIME,
          allowNull: true,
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
      await queryInterface.addIndex("notification_preferences", ["user_uuid"]);
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("notification_preferences").catch(() => {});
  },
};
