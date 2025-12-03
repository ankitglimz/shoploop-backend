"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("watch_history", {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      history_id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal("uuid_generate_v4()"),
        allowNull: false,
        unique: true,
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
      duration_watched: {
        type: Sequelize.FLOAT,
        defaultValue: 0,
        comment: "Duration watched in seconds",
      },
      total_duration: {
        type: Sequelize.FLOAT,
        allowNull: false,
        comment: "Total duration of content in seconds",
      },
      total_duration_watched: {
        type: Sequelize.FLOAT,
        allowNull: false,
        comment: "Total duration of content watched in seconds",
      },
      percentage_watched: {
        type: Sequelize.FLOAT,
        defaultValue: 0,
        comment: "Percentage of content watched (0-100)",
      },
      is_completed: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
        comment: "True if watched more than 90%",
      },
      last_watched_at: {
        type: Sequelize.DATE,
        defaultValue: Sequelize.NOW,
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

    // Add indexes
    await queryInterface.addIndex("watch_history", ["user_id", "content_id"], {
      unique: true,
      name: "idx_watch_history_user_content",
    });

    await queryInterface.addIndex("watch_history", ["user_id"], {
      name: "idx_watch_history_user",
    });

    await queryInterface.addIndex("watch_history", ["content_id"], {
      name: "idx_watch_history_content",
    });

    await queryInterface.addIndex("watch_history", ["last_watched_at"], {
      name: "idx_watch_history_last_watched",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable("watch_history");
  },
};
