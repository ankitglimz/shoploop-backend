"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("comments", {
      comment_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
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

      comment: {
        type: Sequelize.TEXT,
        allowNull: false,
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
    await queryInterface.addIndex("comments", ["content_id"], {
      name: "idx_comments_content_id",
    });
    await queryInterface.addIndex("comments", ["user_id"], {
      name: "idx_comments_user_id",
    });
    await queryInterface.addIndex("comments", ["uuid"], {
      name: "idx_comments_uuid",
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeIndex("comments", "idx_comments_uuid");
    await queryInterface.removeIndex("comments", "idx_comments_user_id");
    await queryInterface.removeIndex("comments", "idx_comments_content_id");
    await queryInterface.dropTable("comments");
  },
};
