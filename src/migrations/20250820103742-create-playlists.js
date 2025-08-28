"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("playlist", {
      playlist_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
        allowNull: false,
      },

      creator_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "creator",
          key: "creator_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      content_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "content",
          key: "content_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      uuid: {
        type: Sequelize.UUID,
        allowNull: false,
        references: {
          model: "user",
          key: "uuid",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },

      playlist_title: {
        type: Sequelize.TEXT,
        allowNull: false,
      },

      is_deleted: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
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
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable("playlist");
  },
};
