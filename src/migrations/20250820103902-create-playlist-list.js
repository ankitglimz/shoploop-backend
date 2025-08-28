"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("playlist_list", {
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

      bundle_price: {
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

    // Helpful indexes
    await queryInterface.addIndex("playlist_list", ["playlist_id"], {
      name: "idx_playlist_list_playlist_id",
    });
    await queryInterface.addIndex("playlist_list", ["creator_id"], {
      name: "idx_playlist_list_creator_id",
    });
    await queryInterface.addIndex("playlist_list", ["uuid"], {
      name: "idx_playlist_list_uuid",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("playlist_list", "idx_playlist_list_uuid");
    await queryInterface.removeIndex(
      "playlist_list",
      "idx_playlist_list_creator_id"
    );
    await queryInterface.removeIndex(
      "playlist_list",
      "idx_playlist_list_playlist_id"
    );
    await queryInterface.dropTable("playlist_list");
  },
};
