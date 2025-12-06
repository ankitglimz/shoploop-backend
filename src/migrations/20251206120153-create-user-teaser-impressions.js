"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("user_teaser_impressions", {
      user_uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
      },

      teaser_id: {
        type: Sequelize.BIGINT,
        allowNull: false,
        primaryKey: true,
        references: { model: "content_teasers", key: "id" },
        onDelete: "CASCADE",
        onUpdate: "CASCADE",
      },

      content_id: {
        type: Sequelize.BIGINT,
        allowNull: false,
      },

      impressions: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },

      last_shown: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
    });

    // Optional: index to speed up queries by content_id
    await queryInterface.addIndex("user_teaser_impressions", ["content_id"], {
      name: "uti_content_id_idx",
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("user_teaser_impressions");
  },
};
