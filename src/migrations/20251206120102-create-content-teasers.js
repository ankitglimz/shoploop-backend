"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("content_teasers", {
      id: {
        type: Sequelize.BIGINT,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },

      content_id: {
        type: Sequelize.BIGINT,
        allowNull: false,
        references: { model: "content", key: "content_id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },

      index_in_set: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },

      url: {
        type: Sequelize.TEXT,
        allowNull: false,
      },

      s3_key: {
        type: Sequelize.TEXT,
        allowNull: false,
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },

      share_link: {
        type: Sequelize.TEXT,
        allowNull: true,
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },

      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    });

    // UNIQUE constraint: 1 row per content_id + index_in_set
    await queryInterface.addConstraint("content_teasers", {
      fields: ["content_id", "index_in_set"],
      type: "unique",
      name: "content_teasers_unique_content_index",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("content_teasers");
  },
};
