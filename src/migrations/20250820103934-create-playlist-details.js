"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("playlist_details", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },

      playlist_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "playlist",
          key: "playlist_id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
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

      price: {
        type: Sequelize.INTEGER,
        defaultValue: 0,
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

    // Optional helpful indexes
    await queryInterface.addIndex("playlist_details", ["playlist_id"], {
      name: "idx_playlist_details_playlist_id",
    });
    await queryInterface.addIndex("playlist_details", ["content_id"], {
      name: "idx_playlist_details_content_id",
    });
    await queryInterface.addIndex("playlist_details", ["creator_id"], {
      name: "idx_playlist_details_creator_id",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex(
      "playlist_details",
      "idx_playlist_details_creator_id"
    );
    await queryInterface.removeIndex(
      "playlist_details",
      "idx_playlist_details_content_id"
    );
    await queryInterface.removeIndex(
      "playlist_details",
      "idx_playlist_details_playlist_id"
    );
    await queryInterface.dropTable("playlist_details");
  },
};
