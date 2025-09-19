"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("likes", {
      like_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },

      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true, // matches your model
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
        unique: true, // matches your model
        references: {
          model: "user",
          key: "uuid",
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

    // Helpful indexes
    await queryInterface.addIndex("likes", ["content_id"], {
      name: "idx_likes_content_id",
    });
    await queryInterface.addIndex("likes", ["user_id"], {
      name: "idx_likes_user_id",
    });
    await queryInterface.addIndex("likes", ["uuid"], {
      name: "idx_likes_uuid",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("likes", "idx_likes_uuid");
    await queryInterface.removeIndex("likes", "idx_likes_user_id");
    await queryInterface.removeIndex("likes", "idx_likes_content_id");
    await queryInterface.dropTable("likes");
  },
};
