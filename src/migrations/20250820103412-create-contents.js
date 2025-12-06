"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("content", {
      content_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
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
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "user",
          key: "user_id",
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
      title: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      description: {
        type: Sequelize.TEXT,
      },
      thumbnail: {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: {},
      },
      teaser: {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: {},
      },
      video: {
        type: Sequelize.JSONB,
        allowNull: true,
        defaultValue: {},
      },
      age_restriction: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      is_playlist: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      genre: {
        type: Sequelize.JSONB,
      },
      tags: {
        type: Sequelize.JSONB,
      },
      is_paid: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      playlist_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: {
          model: "playlist",
          key: "playlist_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      views_count: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      likes_count: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      share_count: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      comment_count: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      status: {
        type: Sequelize.TEXT,
        allowNull: false,
        defaultValue: "pending",
      },
      is_deleted: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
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
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable("content");
  },
};
