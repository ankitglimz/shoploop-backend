"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("device_tokens", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
      },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: "user", key: "user_id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      platform: {
        type: Sequelize.ENUM("android", "ios", "web"),
        allowNull: false,
      },
      token: {
        type: Sequelize.STRING(512),
        allowNull: false,
        unique: true,
      },
      endpoint_arn: {
        type: Sequelize.STRING(2048),
        allowNull: true,
      },
      app_version: {
        type: Sequelize.STRING(64),
        allowNull: true,
      },
      last_seen_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      is_deleted: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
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

    await queryInterface.addIndex("device_tokens", ["user_id", "platform"]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("device_tokens");
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_device_tokens_platform";');
  },
};
